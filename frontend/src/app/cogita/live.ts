/**
 * COGITA — SITZUNGEN IM BROWSER (COGITA.md §10): der Weg zum Dienst, die
 * Schlüssel, und die Leitung in Echtzeit.
 *
 * <b>Der Schlüssel einer Sitzung</b> kommt aus der Epoche ihres Bereichs,
 * abgeleitet wie der Chatschlüssel (`recreatio:v1:cogita-session:<id>:<epoch>`).
 * Mitglieder rechnen ihn selbst; ein Platz bekommt ihn verpackt für seine
 * P-256-Identität (wie in der Rozmowa); wer mit dem Link des Quiz kommt, hat
 * ihn hinter der Raute (`k=`), den der Dienst nie sieht.
 *
 * <b>Antworten und Anmeldungen</b> gehen an die Annahme des Bereichs: nur, wer
 * ihre Rolle hält (der Gastgeber, die Leiter), öffnet sie [I10]. Ohne Annahme
 * nimmt der Teilnehmer den Sitzungsschlüssel.
 *
 * <b>Echtzeit</b>: SignalR (JSON über WebSocket), ohne Bibliothek — Handschlag,
 * `Join`, und was der Hub schickt (`ev`, `state`, `pos`). Geht der WebSocket
 * nicht (ein Hosting ohne), fragt der Browser alle zwei Sekunden selbst.
 */

import { aad, derive, Field, fromBase64Url, KEY_SIZE, open, openText, seal, sealText, sha256, toBase64Url, unwrapKey, unwrapKeyP256, wrapKey, wrapKeyP256 } from '../core/crypto';
import { t, texts } from '../core/i18n';
import { newId } from '../core/ids';
import { API, call, WorkspaceError } from '../core/session';
import type { AnswerSpec, Card } from './cardBasics';
import { stripReading } from './reading/readingSpec';
import { stripInteractive } from './interactive';

/* 2026-11-22 (Part B) — `lesson`: eine Erzählung, die die Klasse zusammen geht (der Leiter führt, alle stimmen ab); `task`: eine Zadanie (Ziel + Klasse + Frist). */
/* 2026-12-02 (0146) — `contest`: Zawody über Türme einer Weltkarte (`contest/`). */
/* 2026-12-27 (0161) — `together`: one text and the place where everybody is (`library/liturgy/show/together.ts`); not a session of Cogita, so no list shows it. */
export type SessionKind = 'live' | 'async' | 'sync' | 'story' | 'game' | 'shared' | 'lesson' | 'task' | 'contest' | 'together';
type SessionState = 'lobby' | 'running' | 'paused' | 'finished' | 'closed';

export const SESSION_KIND_LABEL: Readonly<Record<SessionKind, string>> = texts({
  live: 'cogitaViewsRewards.session.kind.live',
  async: 'cogitaViewsRewards.session.kind.async',
  sync: 'cogitaViewsRewards.session.kind.sync',
  story: 'cogitaViewsRewards.session.kind.story',
  game: 'cogitaViewsRewards.session.kind.game',
  shared: 'cogitaViewsRewards.session.kind.shared',
  lesson: 'cogitaViewsRewards.session.kind.lesson',
  task: 'cogitaViewsRewards.session.kind.task',
  contest: 'cogitaViewsRewards.session.kind.contest',
  together: 'cogitaViewsRewards.session.kind.together'
});

export interface SessionRow {
  readonly sessionId: string;
  readonly areaId: string;
  readonly libraryId: string | null;
  readonly kind: SessionKind;
  readonly state: SessionState;
  readonly epoch: number;
  readonly titleSealed: string | null;
  /** `null`: eine vorübergehende Sitzung (2026-12-21, `contest/temporary.ts`) — geführt vom Browser, der sie anlegte. */
  readonly hostRoleId: string | null;
  readonly pagePath: string | null;
  readonly joinCode: string | null;
  readonly joinable: boolean;
  /** 2026-12-04 — der Hash des Geheimnisses im Link (nur für den Gastgeber): so erkennt jedes Gerät, ob es das Geheimnis aus dem Sitzungsschlüssel ableiten kann. */
  readonly joinHash?: string | null;
  /**
   * 2026-12-23 (§14.6) — bis wann Link und Code gelten (nie verlängert; `sessionLink.ts`). Fehlt es, ist es ein Dienst von vorher.
   * `joinRound` (nur für Gastgeber): die Runde des Geheimnisses — ein neuer Link macht den alten wertlos.
   */
  readonly joinUntil?: string | null;
  readonly joinRound?: number | null;
  readonly endsAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly startedAt: string | null;
  readonly closedAt: string | null;
  readonly host: boolean;
}

export interface SessionEvent {
  readonly sessionId: string;
  readonly seq: number;
  readonly eventId: string;
  readonly kind: string;
  readonly authorRoleId: string | null;
  readonly authorPersonId: string | null;
  readonly authorSeatId: string | null;
  readonly epoch: number;
  readonly sealed: string | null;
  readonly plain: string | null;
  readonly createdAt: string;
}

/** Wie man in eine Sitzung kommt, wenn nicht mit dem Konto: ein Platz, das Geheimnis des Links, ein Code. */
export interface Credentials {
  readonly seat?: string;
  readonly join?: string;
  readonly links?: string;
  /** 2026-11-25 (LiveRoom) — unter welcher Kennung man im Raum ist (Herzschlag; der Gastgeber sieht, wer da ist). */
  readonly participant?: string;
  /** 2026-12-02 (Zawody) — das Geheimnis dieses Geräts; der Dienst rechnet daraus die Kennung (`Cogita.Contest.cs`). */
  readonly entrant?: string;
  /** 2026-12-21 (0147) — das Geheimnis dessen, der eine vorübergehende Sitzung führt (`contest/temporary.ts`). */
  readonly host?: string;
}

const headersOf = (c: Credentials): Record<string, string> => ({
  ...(c.seat === undefined ? {} : { 'X-Recreatio-Seat': c.seat }),
  ...(c.join === undefined ? {} : { 'X-Cogita-Join': c.join }),
  ...(c.participant === undefined ? {} : { 'X-Cogita-Participant': c.participant }),
  ...(c.entrant === undefined ? {} : { 'X-Cogita-Entrant': c.entrant }),
  ...(c.host === undefined ? {} : { 'X-Cogita-Host': c.host })
});

/* -- Schlüssel ------------------------------------------------------------------------- */

const titleAad = (sessionId: string) => aad('cogita', 'session', sessionId, Field.CogitaSession, 1);
const eventAad = (eventId: string) => aad('cogita', 'event', eventId, Field.CogitaEvent, 1);
const seatKeyAad = (sessionId: string, seatId: string, epoch: number) => aad('cogita', 'session_key', `${sessionId}.${seatId}.${epoch}`, Field.CogitaSeatKey, 1);

/** Eine Karte OHNE Antwort — so geht sie zu den Teilnehmern [L3]. */
export function stripCard(card: Card): Card {
  const a = card.answer;
  const answer: AnswerSpec = (() => {
    switch (a.form) {
      case 'text': return { ...a, accepted: [] };
      /* 2026-11-01 — Lücken zum Wählen: die Möglichkeiten (die richtige darunter, sortiert), ohne zu sagen, welche. */
      case 'gap': return { ...a, accepted: [], ...(a.gaps === undefined ? {} : { gaps: a.gaps.map((g) => ({ accepted: [], ...(g.choices === undefined ? {} : { choices: [...new Set([...g.accepted.slice(0, 1), ...g.choices])].sort() }) })) }) };
      case 'number': return { ...a, values: [] };
      case 'date': return { ...a, values: [] };
      case 'one': return { ...a, correct: -1 };
      case 'many': return { ...a, correct: [] };
      case 'truefalse': return { ...a, value: false };
      case 'order': return { ...a, items: [] };
      case 'match': return { ...a, pairs: [] };
      case 'flash': return { ...a, back: [] };
      case 'code': return { ...a, reference: '', createInput: '' };
      case 'point': return a.on === 'map' ? { ...a, target: { lat: 0, lon: 0, r: 0 } } : { ...a, target: { x: 0, y: 0, r: 0 } };
      case 'interactive': return stripInteractive(a);
      /* 2026-11-01 — die Kacheln ohne ihre Folge. */
      case 'build': return { ...a, items: [...a.items].sort(), alternatives: [] };
      /* 2026-11-22 (Homer-Einheit) — der Abschnitt (Werk, Stelle), markierte Zeilen und Rollen bleiben; das Richtige nicht. */
      case 'lines': case 'label': case 'span': return stripReading(a);
    }
  })();
  const { hints: _hints, explanation: _explanation, feedback: _feedback, ...rest } = card;
  return { ...rest, answer, explain: [], fingerprint: '' };
}

/** Der Schlüssel der Sitzung in dieser Epoche — aus dem des Bereichs, nur in eine Richtung. */
export const sessionKeyOf = (areaKey: Uint8Array, sessionId: string, epoch: number): Promise<Uint8Array> =>
  derive(areaKey, `recreatio:v1:cogita-session:${sessionId}:${epoch}`, KEY_SIZE);

export async function sealTitle(key: Uint8Array, sessionId: string, title: string): Promise<string> {
  return toBase64Url(await sealText(key, titleAad(sessionId), title));
}

export async function openTitle(key: Uint8Array, row: SessionRow): Promise<string | null> {
  if (row.titleSealed === null) return null;
  try { return await openText(key, titleAad(row.sessionId), fromBase64Url(row.titleSealed)); } catch { return null; }
}

/** Den Sitzungsschlüssel einem Platz geben — verpackt für seine P-256-Identität. */
async function wrapForSeat(sessionId: string, seatId: string, epoch: number, wrapPublicKey: string, key: Uint8Array): Promise<string> {
  return toBase64Url(await wrapKeyP256(fromBase64Url(wrapPublicKey), seatKeyAad(sessionId, seatId, epoch), key));
}

export async function unwrapForSeat(sessionId: string, seatId: string, epoch: number, wrapPrivate: Uint8Array, sealed: string): Promise<Uint8Array | null> {
  try { return await unwrapKeyP256(wrapPrivate, seatKeyAad(sessionId, seatId, epoch), fromBase64Url(sealed)); } catch { return null; }
}

/* -- Ereignisse versiegeln ---------------------------------------------------------------- */

/*
 * Die Hülle eines Ereignisses beginnt mit einem Byte:
 *   1  unter dem Sitzungsschlüssel (die Epoche steht am Ereignis)
 *   2  für die Annahme: [2 Bytes Länge][verpackter Zufallsschlüssel][Hülle]
 */
export async function sealForSession(key: Uint8Array, eventId: string, body: unknown): Promise<string> {
  const inner = await seal(key, eventAad(eventId), new TextEncoder().encode(JSON.stringify(body)));
  const out = new Uint8Array(1 + inner.length);
  out[0] = 1;
  out.set(inner, 1);
  return toBase64Url(out);
}

export async function sealForIntake(intake: Uint8Array, eventId: string, body: unknown): Promise<string> {
  const content = crypto.getRandomValues(new Uint8Array(KEY_SIZE));
  const wrapped = await wrapKey(intake, eventAad(`${eventId}.key`), content);
  const inner = await seal(content, eventAad(eventId), new TextEncoder().encode(JSON.stringify(body)));
  const out = new Uint8Array(3 + wrapped.length + inner.length);
  out[0] = 2;
  out[1] = wrapped.length >> 8;
  out[2] = wrapped.length & 0xff;
  out.set(wrapped, 3);
  out.set(inner, 3 + wrapped.length);
  return toBase64Url(out);
}

/** Ein Ereignis öffnen — mit dem Sitzungsschlüssel seiner Epoche oder dem privaten der Annahme. `null`: nicht für diesen Browser. */
export async function openEvent(event: SessionEvent, keys: { readonly session: (epoch: number) => Uint8Array | undefined; readonly intake?: Uint8Array | null }): Promise<unknown> {
  if (event.plain !== null && event.sealed === null) {
    try { return JSON.parse(event.plain) as unknown; } catch { return null; }
  }
  if (event.sealed === null) return null;
  try {
    const blob = fromBase64Url(event.sealed);
    if (blob[0] === 1) {
      const key = keys.session(event.epoch);
      if (key === undefined) return null;
      return JSON.parse(new TextDecoder().decode(await open(key, eventAad(event.eventId), blob.slice(1)))) as unknown;
    }
    if (blob[0] === 2 && keys.intake != null) {
      const length = (blob[1] << 8) | blob[2];
      const content = await unwrapKey(keys.intake, eventAad(`${event.eventId}.key`), blob.slice(3, 3 + length));
      return JSON.parse(new TextDecoder().decode(await open(content, eventAad(event.eventId), blob.slice(3 + length)))) as unknown;
    }
  } catch {
    return null;
  }
  return null;
}

/* -- Der Weg zum Dienst ------------------------------------------------------------------- */

interface NewSession {
  readonly areaId: string;
  readonly libraryId: string | null;
  readonly kind: SessionKind;
  readonly epoch: number;
  readonly title: string;
  readonly hostRoleId: string;
  readonly pagePath?: string | null;
  /** Mitmachen per Link (ein Geheimnis) und/oder per Code. */
  readonly joinLink: boolean;
  readonly joinCode: boolean;
  readonly endsAt?: string | null;
  /** 2026-12-23 (§14.6) — wie lange Link und Code gelten, 15–240 Minuten; ohne: 2 h (der Dienst setzt die Grenze). */
  readonly joinMinutes?: number;
  /** 2026-12-28 — only `together`: everybody at their own pace, for so many days (1–31) instead of minutes; the session ends with its link. */
  readonly joinDays?: number;
  /** 2026-12-27 — only `together`: the entries of the editions shown (the service checks that they may be), and at most how many devices. */
  readonly texts?: readonly string[];
  readonly maxDevices?: number;
}

/** Eine Sitzung anlegen. Gibt sie zurück — und das Geheimnis des Links (nur hier, nie beim Dienst). */
export async function createSession(input: NewSession, areaKey: Uint8Array): Promise<{ session: SessionRow; secret: string | null; key: Uint8Array }> {
  const sessionId = newId();
  const key = await sessionKeyOf(areaKey, sessionId, input.epoch);
  const secret = input.joinLink ? await joinSecretOfKey(key, sessionId) : null;
  const session = await call<SessionRow>('/workspace/cogita/sessions', {
    method: 'POST',
    body: JSON.stringify({
      sessionId, areaId: input.areaId, libraryId: input.libraryId, kind: input.kind, epoch: input.epoch,
      titleSealed: await sealTitle(key, sessionId, input.title.trim() || 'Sesja'), hostRoleId: input.hostRoleId,
      pagePath: input.pagePath ?? null, joinHash: secret === null ? null : toBase64Url(await sha256(secret)),
      joinCode: input.joinCode, endsAt: input.endsAt ?? null,
      ...(input.joinMinutes === undefined ? {} : { joinMinutes: input.joinMinutes }),
      ...(input.joinDays === undefined ? {} : { joinDays: input.joinDays }),
      ...(input.texts === undefined ? {} : { texts: input.texts }), ...(input.maxDevices === undefined ? {} : { maxDevices: input.maxDevices })
    })
  });
  return { session, secret, key };
}

/**
 * 2026-12-04 — DAS GEHEIMNIS DES LINKS AUS DEM SITZUNGSSCHLÜSSEL. Bis dahin war es zufällig und lag nur im Browser, der die Sitzung anlegte:
 * auf jedem anderen Gerät der Verwaltung fehlten QR und Link. Jetzt rechnet jedes Gerät, das den Schlüssel hat (Gastgeber, Leiter des
 * Bereichs), es selbst aus — der Dienst kennt weiter nur den Hash.
 */
export async function joinSecretOfKey(key: Uint8Array, sessionId: string): Promise<string> {
  return toBase64Url(await derive(key, `recreatio:v1:cogita-session-join:${sessionId}`, 24));
}

/** Das Geheimnis für den Link dieser Sitzung auf diesem Gerät: das gemerkte (ältere Sitzungen), sonst das abgeleitete — wenn sein Hash stimmt. */
export async function joinSecretFor(row: SessionRow, key: Uint8Array): Promise<string | null> {
  if (row.joinHash === undefined || row.joinHash === null) return null;
  /*
    2026-12-23 (§14.6) — nur ein Geheimnis, dessen Hash stimmt: nach „Nowy link" auf einem anderen Gerät ist das gemerkte alt, und ein
    alter QR-Code hier wäre schlimmer als keiner. Ab Runde 1 kommt es aus dem Bereichsschlüssel — das kann nur `linkSecretFor`
    (`sessionLink.ts`) mit diesem Schlüssel; hier gibt es dann nichts.
  */
  const kept = secretOf(row.sessionId);
  if (kept !== null && toBase64Url(await sha256(kept)) === row.joinHash) return kept;
  if ((row.joinRound ?? 0) > 0) return null;
  const derived = await joinSecretOfKey(key, row.sessionId);
  return toBase64Url(await sha256(derived)) === row.joinHash ? derived : null;
}

/**
 * 2026-12-06 — ÄLTERE SITZUNGEN (vor 2026-12-04): ihr Geheimnis war zufällig und liegt nur im Browser, der sie anlegte. Dieser gibt es
 * einmal versiegelt in den Strom (`join-secret`, unter dem Sitzungsschlüssel — lesen kann es nur, wer den Schlüssel ohnehin hat); jedes
 * andere Gerät des Gastgebers nimmt es von dort, wenn sein Hash stimmt.
 */
export const JOIN_SECRET_KIND = 'join-secret';

/** Das gemerkte Geheimnis, wenn es sich NICHT ableiten lässt (sonst null: nichts weiterzugeben). */
export async function secretToCarry(row: SessionRow, key: Uint8Array): Promise<string | null> {
  const kept = secretOf(row.sessionId);
  if (kept === null || row.joinHash === undefined || row.joinHash === null) return null;
  if (toBase64Url(await sha256(await joinSecretOfKey(key, row.sessionId))) === row.joinHash) return null;
  return toBase64Url(await sha256(kept)) === row.joinHash ? kept : null;
}

/** Ein weitergegebenes Geheimnis — nur, wenn sein Hash der der Sitzung ist. */
export async function carriedSecret(row: SessionRow, carried: unknown): Promise<string | null> {
  if (typeof carried !== 'string' || row.joinHash === undefined || row.joinHash === null) return null;
  return toBase64Url(await sha256(carried)) === row.joinHash ? carried : null;
}

/** 2026-12-28 — my open links of „Together", in every area: what I lead and what I gave out (`show/share.ts`), and how much sheet music lies with it. */
export const loadMyLinks = (): Promise<{ links: readonly { session: SessionRow; bytes: number }[] }> => call('/workspace/cogita/together');
/** One sealed piece of the sheet music of such a link. */
const linkFile = (sessionId: string, fileId: string, n: number): string => `/cogita/session/${encodeURIComponent(sessionId)}/file/${encodeURIComponent(fileId)}/${n}`;
export const putLinkPiece = (sessionId: string, fileId: string, n: number, sealed: Uint8Array, signal?: AbortSignal): Promise<unknown> =>
  call(linkFile(sessionId, fileId, n), { method: 'PUT', body: new Blob([sealed as BlobPart]), ...(signal === undefined ? {} : { signal }) }, { 'Content-Type': 'application/octet-stream' });
export async function getLinkPiece(sessionId: string, fileId: string, n: number, cred: Credentials, signal?: AbortSignal): Promise<Uint8Array> {
  const answer = await fetch(`${API}${linkFile(sessionId, fileId, n)}`, { credentials: 'include', cache: 'no-store', headers: headersOf(cred), ...(signal === undefined ? {} : { signal }) });
  if (!answer.ok) throw Object.assign(new WorkspaceError(t('common.failed')), { status: answer.status });
  return new Uint8Array(await answer.arrayBuffer());
}

/** The sessions of the areas I read. `together` is not among them (`loadMyLinks`): it is nothing to learn with. */
export const loadSessions = async (areaId?: string, libraryId?: string): Promise<{ sessions: readonly SessionRow[] }> => {
  const q = [areaId === undefined ? '' : `areaId=${encodeURIComponent(areaId)}`, libraryId === undefined ? '' : `libraryId=${encodeURIComponent(libraryId)}`].filter(Boolean).join('&');
  const all = await call<{ sessions: readonly SessionRow[] }>(`/workspace/cogita/sessions${q === '' ? '' : `?${q}`}`);
  return { ...all, sessions: all.sessions.filter((s) => s.kind !== 'together') };
};

export const loadSession = (id: string, cred: Credentials = {}): Promise<{ session: SessionRow; seatId: string | null; keys: readonly { epoch: number; keySealed: string }[]; intake: boolean }> =>
  call(`/cogita/session/${encodeURIComponent(id)}`, {}, headersOf(cred));

/** 2026-11-25 (LiveRoom) — der Raum: die Uhr des Dienstes, wann der Gastgeber zuletzt da war (ms), und — nur für ihn — wer jetzt da ist. */
export interface Pulse {
  readonly now: number;
  readonly hostAgo: number | null;
  readonly present: readonly { readonly participant: string; readonly ago: number }[] | null;
  /** 2026-12-27 — `together`: how long a device without a WebSocket waits before it asks again (longer the more there are). */
  readonly every?: number | null;
}

/**
 * 2026-12-21 — GIVE UP AFTER `ms`: a request that hangs on a bad line (no error for minutes) would otherwise hold back everything after it.
 * `undefined`: as long as the browser likes.
 */
const giveUp = (ms: number | undefined): RequestInit => (ms !== undefined && typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? { signal: AbortSignal.timeout(Math.round(ms)) } : {});

export const loadEvents = (id: string, after: number, cred: Credentials = {}, ms?: number): Promise<{ session: SessionRow; events: readonly SessionEvent[]; last: number; pulse?: Pulse }> =>
  call(`/cogita/session/${encodeURIComponent(id)}/events?after=${after}`, giveUp(ms), headersOf(cred));

interface EventOut {
  readonly eventId: string;
  readonly kind: string;
  readonly epoch: number;
  readonly sealed?: string;
  readonly plain?: string;
  readonly authorRoleId?: string;
  readonly authorPersonId?: string;
}

/** The service keeps an event only once (`eventId`): whoever sends again after a failure sends the same number. */
export const postEvents = (id: string, events: readonly EventOut[], cred: Credentials = {}, ms?: number): Promise<{ events: readonly { eventId: string; seq: number }[] }> =>
  call(`/cogita/session/${encodeURIComponent(id)}/events`, { method: 'POST', body: JSON.stringify({ events }), ...giveUp(ms) }, headersOf(cred));

export const setSessionState = (id: string, state: SessionState, cred: Credentials = {}, more: { endsAt?: string | null } = {}): Promise<SessionRow> =>
  call(`/cogita/session/${encodeURIComponent(id)}/state`, { method: 'POST', body: JSON.stringify({ state, ...more }) }, headersOf(cred));

export const joinByCode = (code: string): Promise<{ session: SessionRow; join: string }> =>
  call('/cogita/join', { method: 'POST', body: JSON.stringify({ code: code.trim().toUpperCase() }) });

export const seatSessions = (token: string): Promise<{ sessions: readonly { session: SessionRow; keys: readonly { epoch: number; keySealed: string }[] }[] }> =>
  call(`/seat/${encodeURIComponent(token)}/cogita/sessions`);

export const deleteSession = (id: string): Promise<{ deleted: boolean }> =>
  call(`/workspace/cogita/session/${encodeURIComponent(id)}`, { method: 'DELETE' });

/** Den Plätzen des Bereichs den Schlüssel geben, die ihn noch nicht haben — still, wie in der Rozmowa. */
export async function deliverSessionKeys(sessionId: string, keys: ReadonlyMap<number, Uint8Array>, byRoleId: string): Promise<number> {
  const { seats } = await call<{ seats: readonly { seatId: string; wrapPublicKey: string; epochs: readonly number[] }[] }>(`/workspace/cogita/session/${encodeURIComponent(sessionId)}/seats`);
  const out: { seatId: string; epoch: number; keySealed: string }[] = [];
  for (const seat of seats) {
    for (const [epoch, key] of keys) {
      if (seat.epochs.includes(epoch)) continue;
      try { out.push({ seatId: seat.seatId, epoch, keySealed: await wrapForSeat(sessionId, seat.seatId, epoch, seat.wrapPublicKey, key) }); } catch { /* nächster */ }
    }
  }
  let granted = 0;
  for (let at = 0; at < out.length; at += 400) {
    const done = await call<{ granted: number }>(`/workspace/cogita/session/${encodeURIComponent(sessionId)}/keys`, { method: 'POST', body: JSON.stringify({ byRoleId, keys: out.slice(at, at + 400) }) });
    granted += done.granted;
  }
  return granted;
}

/* -- Das Geheimnis des Links (nur in diesem Browser des Gastgebers) ----------------------------- */

const SECRETS = 'recreatio:cogita:secrets';
export function rememberSecret(sessionId: string, secret: string): void {
  try { const all = JSON.parse(localStorage.getItem(SECRETS) ?? '{}') as Record<string, string>; all[sessionId] = secret; localStorage.setItem(SECRETS, JSON.stringify(all)); } catch { /* nur jetzt */ }
}
export function secretOf(sessionId: string): string | null {
  try { return (JSON.parse(localStorage.getItem(SECRETS) ?? '{}') as Record<string, string>)[sessionId] ?? null; } catch { return null; }
}

/* -- Ein Link zum Mitmachen --------------------------------------------------------------- */

/** Der Link für das Quiz: die Seite, die Sitzung, das Geheimnis und der Schlüssel (hinter der Raute). */
export function joinLink(pagePath: string, sessionId: string, secret: string, key: Uint8Array, epoch: number): string {
  const base = typeof window === 'undefined' ? 'https://recreatio.pl/' : `${window.location.origin}${window.location.pathname}`;
  return `${base}#/${pagePath}?sesja=${encodeURIComponent(sessionId)}&j=${encodeURIComponent(secret)}&k=${toBase64Url(key)}&e=${epoch}`;
}

export interface Ticket {
  readonly sessionId: string;
  readonly join: string;
  readonly key: Uint8Array | null;
  readonly epoch: number | null;
  /** 2026-12-23 — Zawody: der QR zum Wiedereinstieg einer Person (`w`) — dieses Gerät spielt für sie weiter. */
  readonly rejoin?: string | null;
}

const TICKETS = 'recreatio:cogita:tickets';

/** A key cut short on the way (a QR code half read, an address broken by a message) is no key, not an error of the whole page. */
function keyIn(word: string | null): Uint8Array | null {
  if (word === null) return null;
  try { return fromBase64Url(word); } catch { return null; }
}

/** Was ein Link zum Mitmachen trug — aus der Adresse genommen (und daraus entfernt), in diesem Tab behalten. */
export function ticketFromAddress(hash: string): Ticket | null {
  const at = hash.indexOf('?');
  if (at < 0) return null;
  const params = new URLSearchParams(hash.slice(at + 1));
  const sessionId = params.get('sesja');
  const join = params.get('j');
  if (sessionId === null || join === null) return null;
  const k = params.get('k');
  const e = params.get('e');
  const w = params.get('w');
  const ticket: Ticket = { sessionId, join, key: keyIn(k), epoch: e === null ? null : Number(e), rejoin: w === null || w.length > 128 ? null : w };
  keepTicket(ticket);
  return ticket;
}

export function keepTicket(ticket: Ticket): void {
  try {
    const all = JSON.parse(sessionStorage.getItem(TICKETS) ?? '{}') as Record<string, unknown>;
    all[ticket.sessionId] = { join: ticket.join, key: ticket.key === null ? null : toBase64Url(ticket.key), epoch: ticket.epoch, rejoin: ticket.rejoin ?? null };
    sessionStorage.setItem(TICKETS, JSON.stringify(all));
  } catch { /* nur in diesem Bild */ }
}

export function ticketOf(sessionId: string): Ticket | null {
  try {
    const all = JSON.parse(sessionStorage.getItem(TICKETS) ?? '{}') as Record<string, { join?: string; key?: string | null; epoch?: number | null; rejoin?: string | null }>;
    const one = all[sessionId];
    if (one?.join === undefined) return null;
    return { sessionId, join: one.join, key: typeof one.key === 'string' ? fromBase64Url(one.key) : null, epoch: typeof one.epoch === 'number' ? one.epoch : null, rejoin: typeof one.rejoin === 'string' ? one.rejoin : null };
  } catch {
    return null;
  }
}

/** Wer in dieser Sitzung mitmacht (ohne Konto): eine Kennung je Sitzung und Gerät, die bleibt, solange der Tab lebt. */
export function participantId(sessionId: string): string {
  const slot = `recreatio:cogita:me:${sessionId}`;
  try {
    const had = localStorage.getItem(slot);
    if (had !== null) return had;
    const made = newId();
    localStorage.setItem(slot, made);
    return made;
  } catch {
    return newId();
  }
}

/* -- Die Leitung ---------------------------------------------------------------------------------- */

const RS = '\u001e';

export interface Connection {
  /** Ob gerade der WebSocket trägt (sonst fragt der Browser selbst). */
  readonly realtime: () => boolean;
  readonly close: () => void;
  /** Jetzt nachsehen (etwa nach dem eigenen Schreiben). */
  readonly poke: () => void;
}

export interface Listen {
  readonly onEvents: (events: readonly SessionEvent[]) => void;
  readonly onState?: (session: SessionRow) => void;
  readonly onPosition?: (pos: { player: string; team: string | null; lat: number; lon: number; accuracy: number | null; at: string }) => void;
  readonly onError?: (message: string) => void;
  /** 2026-12-21 — der Dienst kennt die Sitzung nicht (mehr): gelöscht, abgelaufen oder durch eine neue ersetzt. */
  readonly onGone?: () => void;
  /** 2026-12-27 — the service answered, but not with the events (429: as many devices as allowed are here). */
  readonly onRefused?: (status: number) => void;
  /** 2026-11-25 (LiveRoom) — nach jedem Abruf: der Raum, und wie weit die Uhr dieses Geräts von der des Dienstes abweicht. */
  readonly onPulse?: (pulse: Pulse | null, offset: number) => void;
  /** 2026-12-02 (Zawody) — nach jedem Abruf: ob alles da ist (der Dienst gibt höchstens 2000 je Abruf; ist die Seite voll, kommt gleich die nächste). */
  readonly onCaughtUp?: (caughtUp: boolean) => void;
}

/**
 * 2026-11-25 (LiveRoom) — IM RAUM: jede Sekunde ein Abruf des Neuen (er ist zugleich der Herzschlag), auch wenn der WebSocket trägt;
 * im Hintergrund alle 5 s. Ohne Raum wie bisher (2 s ohne, 15 s mit WebSocket).
 */
export interface ConnectOptions {
  readonly room?: boolean;
  /**
   * 2026-12-27 — QUIET ON THE LINE (many phones behind one address): with the WebSocket one request a minute, without it one every 5 s or as
   * the service says (`Pulse.every`), always spread in time; a WebSocket that does not open is tried again after 10 s, 30 s … 5 min.
   */
  readonly quiet?: boolean;
}
/** How long a quiet device waits: `live` (the WebSocket carries), `every` (what the service said), `random` in 0…1. */
export const quietWait = (live: boolean, every: number | null | undefined, random: number): number => (live ? 60_000 + random * 15_000 : Math.max(5000, every ?? 0) * (1 + random * 0.3));
export const quietRetry = (tries: number, random: number): number => Math.min(300_000, 10_000 * 3 ** Math.max(0, tries - 1)) * (0.8 + random * 0.4);

/**
 * MIT DER SITZUNG VERBUNDEN BLEIBEN: der Hub schickt, was neu ist; fällt er
 * aus oder geht er nicht, holt der Browser alle zwei Sekunden selbst (und
 * nach jedem eigenen Schreiben sofort). Ereignisse kommen nie doppelt und in
 * ihrer Reihenfolge an.
 */
export function connect(sessionId: string, cred: Credentials, listen: Listen, after = 0, options: ConnectOptions = {}): Connection {
  let last = after;
  let closed = false;
  let socket: WebSocket | null = null;
  let live = false;
  let timer: number | null = null;
  let fetching = false;
  let again = false;
  let gone = false;
  /* 2026-12-21 — how many times in a row it failed, and how long the last one took: a slow line gets more time and fewer requests. */
  let failures = 0;
  let took = 0;
  let every: number | null | undefined;
  let tries = 0;

  const deliver = (events: readonly SessionEvent[]) => {
    const fresh = events.filter((e) => e.seq > last).sort((a, b) => a.seq - b.seq);
    if (fresh.length === 0) return;
    last = fresh[fresh.length - 1].seq;
    listen.onEvents(fresh);
  };

  const pull = async () => {
    if (closed) return;
    if (fetching) { again = true; return; }
    fetching = true;
    const asked = Date.now();
    try {
      /* The first one may be long (the whole stream, with all questions); later ones are small. */
      const done = await loadEvents(sessionId, last, cred, Math.min(60_000, (last === after ? 30_000 : 10_000) * 2 ** failures));
      failures = 0;
      every = done.pulse?.every;
      took = Date.now() - asked;
      gone = false;
      deliver(done.events);
      /* Eine volle Seite: gleich weiter, bis alles da ist (ein langer Strom nach dem Neuladen). */
      const full = done.events.length >= 2000;
      if (full) again = true;
      listen.onCaughtUp?.(!full);
      listen.onState?.(done.session);
      /* Ein Dienst ohne Raum (noch nicht ausgerollt) schickt keinen — dann zählt nur, dass der Abruf gelang. */
      listen.onPulse?.(done.pulse ?? null, done.pulse === undefined ? 0 : done.pulse.now - Math.round((asked + Date.now()) / 2));
    } catch (e) {
      const status = (e as { status?: unknown } | null)?.status;
      if (status === 404) { gone = true; listen.onGone?.(); } else if (typeof status === 'number') listen.onRefused?.(status);
      failures = Math.min(4, failures + 1);
      /* Broken off in the middle of the answer: the browser's own words help nobody. */
      listen.onError?.(e instanceof WorkspaceError ? e.message : t('cogitaViewsRewards.session.connectFailed'));
      /* A quiet device whose question failed asks again soon, not in a minute. */
      if (options.quiet === true) schedule();
    } finally {
      fetching = false;
      if (again) { again = false; void pull(); }
    }
  };

  const schedule = () => {
    if (closed) return;
    if (timer !== null) window.clearTimeout(timer);
    /* Eine Sitzung, die es nicht mehr gibt, wird nicht jede Sekunde gefragt. */
    const wait = options.quiet === true ? (gone ? 60_000 : quietWait(live && failures === 0, every, Math.random()) * 2 ** failures) : gone ? 15_000 : options.room === true ? (document.visibilityState === 'hidden' ? 5000 : Math.max(1000, Math.min(3000, took * 2))) : live ? 15_000 : 2000;
    timer = window.setTimeout(() => { void pull().finally(schedule); }, wait);
  };

  const open = () => {
    if (closed || typeof WebSocket === 'undefined') return;
    const base = API.startsWith('http') ? API.replace(/^http/, 'ws') : `${window.location.origin.replace(/^http/, 'ws')}${API}`;
    let ws: WebSocket;
    try { ws = new WebSocket(`${base}/cogita/hub`); } catch { return; }
    socket = ws;
    let handshaken = false;
    ws.onopen = () => { ws.send(`${JSON.stringify({ protocol: 'json', version: 1 })}${RS}`); };
    ws.onmessage = (message) => {
      for (const frame of String(message.data).split(RS)) {
        if (frame.trim() === '') continue;
        let parsed: { type?: number; target?: string; arguments?: unknown[]; invocationId?: string; result?: { ok?: boolean }; error?: string };
        try { parsed = JSON.parse(frame) as typeof parsed; } catch { continue; }
        if (!handshaken) {
          handshaken = true;
          if (parsed.error !== undefined) { ws.close(); return; }
          ws.send(`${JSON.stringify({ type: 1, invocationId: '1', ...(options.quiet === true && cred.join !== undefined ? { target: 'JoinAs', arguments: [sessionId, cred.join, cred.participant ?? null] } : cred.host === undefined
            ? { target: 'Join', arguments: [sessionId, cred.links ?? null, cred.seat ?? null, cred.join ?? null] }
            : { target: 'JoinHost', arguments: [sessionId, cred.host] }) })}${RS}`);
          continue;
        }
        if (parsed.type === 3 && parsed.invocationId === '1') {
          live = parsed.result?.ok === true;
          if (!live) ws.close(); else tries = 0;
          /* What came between the first question and this moment: a quiet device asks a little later, so that not all do at once. */
          if (options.quiet === true) window.setTimeout(() => void pull(), Math.random() * 1500); else void pull();
          schedule();
          continue;
        }
        if (parsed.type === 6) { ws.send(`${JSON.stringify({ type: 6 })}${RS}`); continue; }
        if (parsed.type === 7) { ws.close(); continue; }
        if (parsed.type === 1 && parsed.target === 'ev' && Array.isArray(parsed.arguments)) {
          const event = parsed.arguments[0] as SessionEvent;
          if (event.seq === last + 1) deliver([event]);
          else if (event.seq > last) void pull();
        }
        if (parsed.type === 1 && parsed.target === 'state' && Array.isArray(parsed.arguments)) listen.onState?.(parsed.arguments[0] as SessionRow);
        if (parsed.type === 1 && parsed.target === 'pos' && Array.isArray(parsed.arguments)) listen.onPosition?.(parsed.arguments[0] as never);
      }
    };
    ws.onclose = () => {
      live = false;
      socket = null;
      schedule();
      tries += 1;
      if (!closed) window.setTimeout(open, options.quiet === true ? quietRetry(tries, Math.random()) : 5000 + Math.random() * 5000);
    };
    ws.onerror = () => { /* onclose folgt */ };
  };

  /* The line is back, or the window: a quiet device does not wait for its minute. */
  const back = () => { if (document.visibilityState !== 'hidden') { void pull(); if (socket === null) { tries = 0; open(); } } };
  if (options.quiet === true) { window.addEventListener('online', back); document.addEventListener('visibilitychange', back); }

  void pull();
  schedule();
  open();

  return {
    realtime: () => live,
    poke: () => { void pull(); },
    close: () => {
      closed = true;
      window.removeEventListener('online', back);
      document.removeEventListener('visibilitychange', back);
      if (timer !== null) window.clearTimeout(timer);
      socket?.close();
    }
  };
}
