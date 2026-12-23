/**
 * 2026-12-02 — ZAWODY: anlegen, die Schlüssel, der Strom (`contestModel.ts` liest ihn).
 *
 * <code>
 *   der Schlüssel der Sitzung   wie jede Sitzung (`live.ts`): aus der Epoche des Bereichs; wer mit dem QR kommt, hat ihn hinter
 *                               der Raute; wer den Code tippt, bekommt ihn von der Leinwand — verpackt für das P-256-Paar,
 *                               das sein Gerät beim Beitreten nennt (`grant`)
 *   das Paar des Gastgebers     Anmeldungen (Name, Team) und Antworten gehen versiegelt AN DEN GASTGEBER (ECIES, Hülle 3): auch
 *                               wer den Schlüssel der Sitzung hat, liest sie nicht; der Dienst gibt sie ohnehin nur Gastgebern
 *   wer ich bin                 ein Geheimnis je Sitzung und Gerät (localStorage); der Dienst rechnet daraus die Kennung
 * </code>
 *
 * Die privaten Teile stehen in der Konfiguration (versiegelt unter dem Schlüssel der Sitzung), damit jede Leinwand des
 * Gastgebers — auch auf einem anderen Gerät — entscheiden kann. Wer mit dem QR-Schlüssel kommt, könnte sie lesen; Anmeldungen
 * und Antworten anderer bekommt er vom Dienst trotzdem nie.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { aad, Field, fromBase64Url, KEY_SIZE, open, seal, sha256, toBase64Url, unwrapKeyP256, wrapKeyP256 } from '../../core/crypto';
import { isObject } from '../../core/jsonKit';
import { newId } from '../../core/ids';
import type { Card } from '../cardBasics';
import type { LiveRules } from '../rules';
import {
  connect, openEvent, postEvents, sealForSession,
  type Connection, type Credentials, type SessionEvent, type SessionRow
} from '../live';
import type { RoomPulse } from '../sessionEvents';
import { createSessionFrom } from '../sessionCore';
import type { CogitaLibrary } from '../store';
import type { Me } from '../../core/me';
import { patience } from './contestNet';
import { readContest, readTheme, type ContestConfig, type ContestMode, type ContestOrder, type ContestState, type ContestTheme, type Ev } from './contestModel';

/* -- Schlüssel ------------------------------------------------------------------------------------------------------------ */

const toHostAad = (eventId: string) => aad('cogita', 'contest_event', eventId, Field.CogitaEvent, 1);
const grantAad = (sessionId: string, participant: string, epoch: number) => aad('cogita', 'contest_grant', `${sessionId}.${participant}.${epoch}`, Field.CogitaSeatKey, 1);
const utf8 = new TextEncoder();

/** Ein P-256-Paar (ECDH), Base64url: spki / pkcs8. */
export async function newP256(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const [pub, priv] = await Promise.all([crypto.subtle.exportKey('spki', pair.publicKey), crypto.subtle.exportKey('pkcs8', pair.privateKey)]);
  return { publicKey: toBase64Url(new Uint8Array(pub)), privateKey: toBase64Url(new Uint8Array(priv)) };
}

/** Versiegelt an den Gastgeber: [3][2 Bytes Länge][verpackter Zufallsschlüssel][Hülle]. */
export async function sealToHost(hostPublic: string, eventId: string, body: unknown): Promise<string> {
  const content = crypto.getRandomValues(new Uint8Array(KEY_SIZE));
  const wrapped = await wrapKeyP256(fromBase64Url(hostPublic), toHostAad(`${eventId}.key`), content);
  const inner = await seal(content, toHostAad(eventId), utf8.encode(JSON.stringify(body)));
  const out = new Uint8Array(3 + wrapped.length + inner.length);
  out[0] = 3;
  out[1] = wrapped.length >> 8;
  out[2] = wrapped.length & 0xff;
  out.set(wrapped, 3);
  out.set(inner, 3 + wrapped.length);
  return toBase64Url(out);
}

async function openFromHost(hostPrivate: Uint8Array, eventId: string, blob: Uint8Array): Promise<unknown> {
  const length = (blob[1]! << 8) | blob[2]!;
  const content = await unwrapKeyP256(hostPrivate, toHostAad(`${eventId}.key`), blob.slice(3, 3 + length));
  return JSON.parse(new TextDecoder().decode(await open(content, toHostAad(eventId), blob.slice(3 + length)))) as unknown;
}

/** Den Schlüssel der Sitzung einem Gerät geben, das mit dem Code kam. */
export async function grantKey(sessionId: string, participant: string, publicKey: string, epoch: number, key: Uint8Array): Promise<string> {
  return toBase64Url(await wrapKeyP256(fromBase64Url(publicKey), grantAad(sessionId, participant, epoch), key));
}

export async function openGrant(sessionId: string, participant: string, privateKey: string, epoch: number, wrapped: string): Promise<Uint8Array | null> {
  try { return await unwrapKeyP256(fromBase64Url(privateKey), grantAad(sessionId, participant, epoch), fromBase64Url(wrapped)); } catch { return null; }
}

/* -- Wer ich bin ---------------------------------------------------------------------------------------------------------- */

const slot = (sessionId: string, what: string) => `recreatio:cogita:contest:${what}:${sessionId}`;
const readLocal = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const writeLocal = (key: string, value: string): void => { try { localStorage.setItem(key, value); } catch { /* nur jetzt */ } };

const memory = new Map<string, string>();
const kept = (key: string, make: () => string): string => {
  const had = readLocal(key) ?? memory.get(key);
  if (had !== undefined && had !== null) return had;
  const made = make();
  writeLocal(key, made);
  memory.set(key, made);
  return made;
};

/** Das Geheimnis dieses Geräts in diesen Zawody (43 Zeichen). */
export const entrantSecret = (sessionId: string): string => kept(slot(sessionId, 'secret'), () => toBase64Url(crypto.getRandomValues(new Uint8Array(32))));

/** Die Kennung zum Geheimnis — wie der Dienst sie rechnet (`Cogita.EntrantId`). */
export async function entrantIdOf(secret: string): Promise<string> {
  const hash = await sha256(secret);
  return `e${[...hash.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** Das P-256-Paar dieses Geräts (für die Freigabe des Schlüssels). */
export async function entrantPair(sessionId: string): Promise<{ publicKey: string; privateKey: string }> {
  const had = readLocal(slot(sessionId, 'pair')) ?? memory.get(slot(sessionId, 'pair'));
  if (had != null) { try { const p = JSON.parse(had) as { publicKey: string; privateKey: string }; if (typeof p.publicKey === 'string') return p; } catch { /* neu */ } }
  const made = await newP256();
  writeLocal(slot(sessionId, 'pair'), JSON.stringify(made));
  memory.set(slot(sessionId, 'pair'), JSON.stringify(made));
  return made;
}

/** Unter welchem Namen dieses Gerät beigetreten ist (`null`: noch nicht). */
export const joinedAs = (sessionId: string): { name: string; team: string | null } | null => {
  const had = readLocal(slot(sessionId, 'joined'));
  if (had === null) return null;
  try { const j = JSON.parse(had) as { name?: unknown; team?: unknown }; return typeof j.name === 'string' ? { name: j.name, team: typeof j.team === 'string' ? j.team : null } : null; } catch { return null; }
};
export const rememberJoined = (sessionId: string, name: string, team: string | null): void => writeLocal(slot(sessionId, 'joined'), JSON.stringify({ name, team }));

/**
 * Dieser Tab als Leinwand oder Pult — NEU bei jedem Laden der Seite (nur im Speicher). Eine neu geladene Leinwand meldet sich
 * damit neu, und Befehle von vorher gelten als erledigt; ein verdoppelter Tab ist ein anderer Tab (nie zwei, die entscheiden).
 */
export const screenTab = (): string => newId();

/* -- Anlegen -------------------------------------------------------------------------------------------------------------- */

export interface NewContest {
  /** Wo die Zawody liegen: der Bereich der Baza oder eine Klasse (gewählt im gemeinsamen Formular, `SessionForm.tsx`). */
  readonly areaId: string;
  readonly title: string;
  readonly mode: ContestMode;
  readonly rules: LiveRules;
  readonly theme: ContestTheme;
  readonly viewKey: string;
  readonly towers: readonly string[];
  readonly cards: readonly string[];
  readonly order: ContestOrder;
  readonly raceSeconds: number;
  /** Den Plätzen des Bereichs den Schlüssel geben (Zawody für eine Klasse). */
  readonly deliver?: boolean;
  /** 2026-12-23 (§14.6) — wie lange Link und Code gelten (15–240 Minuten, ohne: 2 h). */
  readonly joinMinutes?: number;
}

/**
 * ZAWODY ANLEGEN: die Sitzung (mit QR-Geheimnis und Code), das Paar des Gastgebers, die Konfiguration.
 * 2026-12-06 — über die eine Stelle, an der jede Sitzung entsteht (`sessionCore.ts`).
 */
export async function createContest(lib: CogitaLibrary, me: Me, input: NewContest): Promise<SessionRow> {
  const pair = await newP256();
  const config: ContestConfig = {
    v: 1, title: input.title, mode: input.mode, rules: input.rules, theme: input.theme, libraryId: lib.libraryId, viewKey: input.viewKey, towers: input.towers,
    cards: input.cards, order: input.order, raceSeconds: input.raceSeconds, hostPublic: pair.publicKey, hostPrivate: pair.privateKey
  };
  /* Offen: was ein Gerät ohne Schlüssel zum Beitreten braucht. */
  const meta = { contest: 1, hostPublic: pair.publicKey, mode: input.mode, theme: input.theme, total: input.cards.length, library: lib.libraryId };
  return createSessionFrom(lib, me, { areaId: input.areaId, kind: 'contest', title: input.title, joinLink: true, joinCode: true, deliver: input.deliver === true, joinMinutes: input.joinMinutes }, config, meta);
}

/** Der Link zum Mitmachen: die Sitzung, das Geheimnis, der Schlüssel (hinter der Raute — der Dienst sieht ihn nie). */
export function contestLink(sessionId: string, secret: string, key: Uint8Array, epoch: number): string {
  const base = typeof window === 'undefined' ? 'https://recreatio.pl/' : `${window.location.origin}${window.location.pathname}`;
  return `${base}#/zawody?sesja=${encodeURIComponent(sessionId)}&j=${encodeURIComponent(secret)}&k=${toBase64Url(key)}&e=${epoch}`;
}

/* -- 2026-12-23: DER QR ZUM WIEDEREINSTIEG (`contestModel.ts` `RejoinOffer`) ---------------------------------------------------- */

/** Ein neues Geheimnis für den QR einer Person (nur im QR und, versiegelt, im Beitritt des neuen Geräts). */
export const newRejoinToken = (): string => toBase64Url(crypto.getRandomValues(new Uint8Array(18)));

/** Sein Abdruck — der steht offen im Strom. */
export const rejoinHash = async (token: string): Promise<string> => toBase64Url(await sha256(`rejoin:${token}`));

/** Der Link zum Mitmachen, der zugleich sagt: „du bist wieder diese Person" (`w`). */
export const rejoinLink = (link: string, token: string): string => `${link}&w=${encodeURIComponent(token)}`;

/** Die offene Hälfte von `meta`: was ein Gerät ohne Schlüssel braucht. */
export function metaOf(raw: readonly SessionEvent[]): { hostPublic: string; mode: ContestMode; total: number; theme: ContestTheme } | null {
  for (const e of raw) {
    if (e.kind !== 'meta' || e.plain === null) continue;
    try {
      const m = JSON.parse(e.plain) as Record<string, unknown>;
      if (m.contest === 1 && typeof m.hostPublic === 'string') return { hostPublic: m.hostPublic, mode: m.mode === 'race' ? 'race' : 'live', total: typeof m.total === 'number' ? m.total : 0, theme: readTheme(m.theme) };
    } catch { /* weiter */ }
  }
  return null;
}

/* -- Senden --------------------------------------------------------------------------------------------------------------- */

/** Ein Ereignis des Gastgebers: versiegelt unter dem Schlüssel der Sitzung und/oder offen. */
/* 2026-12-21 — `ids`: the numbers of a decision that is sent again (filled at the first attempt) — the service keeps each only once. */
export async function postHost(sessionId: string, key: Uint8Array, epoch: number, list: readonly { kind: string; body?: unknown; plain?: unknown }[], cred: Credentials = {}, ids: string[] = []): Promise<void> {
  const out = [];
  for (const [i, one] of list.entries()) {
    const eventId = ids[i] ?? newId();
    ids[i] = eventId;
    out.push({
      eventId, kind: one.kind, epoch,
      ...(one.body === undefined ? {} : { sealed: await sealForSession(key, eventId, one.body) }),
      ...(one.plain === undefined ? {} : { plain: JSON.stringify(one.plain) })
    });
  }
  for (let at = 0; at < out.length; at += 40) {
    const part = out.slice(at, at + 40);
    await postEvents(sessionId, part, cred, patience(0, part.reduce((n, e) => n + (e.sealed?.length ?? 0) + (e.plain?.length ?? 0), 0)));
  }
}

/**
 * Ein Ereignis eines Teilnehmers: offen die Kennung (für das Tor des Dienstes), versiegelt an den Gastgeber. 2026-12-06 — `author`:
 * die eigene Person (ein Konto der Klasse); der Dienst nimmt sie nur an, wenn das Konto sie hält — so weiss der Gastgeber, wer aus
 * der Klasse es ist (ein Platz ist ohnehin als er selbst benannt).
 */
export async function postEntrant(sessionId: string, cred: Credentials, hostPublic: string, kind: 'join' | 'answer' | 'ready', plain: Record<string, unknown>, body: unknown, author?: string): Promise<void> {
  const eventId = newId();
  await postEvents(sessionId, [{ eventId, kind, epoch: 0, plain: JSON.stringify(plain), sealed: await sealToHost(hostPublic, eventId, body), ...(author === undefined ? {} : { authorPersonId: author }) }], cred, 20_000);
}

/**
 * 2026-12-21 — ANSWERS, several at once and as often as needed: each under the number it got when it was given, so an answer whose
 * confirmation was lost is not kept twice. `failures`: how often it failed before (it gets more time).
 */
export async function postAnswers(sessionId: string, cred: Credentials, hostPublic: string, participant: string, list: readonly { readonly eventId: string; readonly index: number; readonly body: Record<string, unknown> }[], failures: number): Promise<void> {
  const events = [];
  for (const one of list) {
    events.push({ eventId: one.eventId, kind: 'answer', epoch: 0, plain: JSON.stringify({ participant, index: one.index }), sealed: await sealToHost(hostPublic, one.eventId, { participant, index: one.index, ...one.body }) });
  }
  await postEvents(sessionId, events, cred, patience(failures));
}

/* -- Der Strom ------------------------------------------------------------------------------------------------------------ */

const parsePlain = (text: string | null): unknown => { if (text === null) return null; try { return JSON.parse(text) as unknown; } catch { return null; } };

export interface ContestStream {
  readonly state: ContestState;
  readonly raw: readonly SessionEvent[];
  readonly session: SessionRow | null;
  readonly pulse: RoomPulse | null;
  /** 2026-12-21 — when something last came from the service (this device's clock, ms). */
  readonly heardAt: number;
  readonly failing: string | null;
  readonly realtime: boolean;
  /** Der ganze Strom ist da und geöffnet, so weit dieser Browser kann — erst dann entscheidet eine Leinwand. */
  readonly ready: boolean;
  /** 2026-12-21 — es gibt sie nicht mehr (beendet, abgelaufen, durch eine neue ersetzt). */
  readonly gone: boolean;
  readonly poke: () => void;
}

/**
 * VERBUNDEN BLEIBEN UND LESEN: der Strom der Sitzung (Hub, sonst jede Sekunde nachfragen — zugleich der Herzschlag), jedes
 * Ereignis geöffnet, so weit dieser Browser kann — unter dem Schlüssel der Sitzung (`keys`), an den Gastgeber Versiegeltes mit
 * dem privaten Teil aus der Konfiguration. Kommt ein Schlüssel später (Freigabe), wird nachgeöffnet, ohne neu zu verbinden.
 */
export function useContestStream(sessionId: string, cred: Credentials, keys: ReadonlyMap<number, Uint8Array>): ContestStream {
  const [raw, setRaw] = useState<readonly SessionEvent[]>([]);
  const [session, setSession] = useState<SessionRow | null>(null);
  const [pulse, setPulse] = useState<RoomPulse | null>(null);
  const [failing, setFailing] = useState<string | null>(null);
  const heard = useRef(Date.now());
  const [gone, setGone] = useState(false);
  const [realtime, setRealtime] = useState(false);
  const [caughtUp, setCaughtUp] = useState(false);
  const [decodedLength, setDecodedLength] = useState(-1);
  const conn = useRef<Connection | null>(null);
  useEffect(() => {
    setRaw([]);
    setCaughtUp(false);
    setGone(false);
    const c = connect(sessionId, cred, {
      onEvents: (events) => { heard.current = Date.now(); setRaw((was) => [...was, ...events]); },
      onState: (s) => { heard.current = Date.now(); setSession(s); setFailing(null); setGone(false); },
      onGone: () => setGone(true),
      onPulse: (p, offset) => setPulse({ at: Date.now(), pulse: p, offset }),
      onError: setFailing,
      onCaughtUp: setCaughtUp
    }, 0, { room: true });
    conn.current = c;
    const tm = window.setInterval(() => setRealtime(c.realtime()), 3000);
    return () => { c.close(); window.clearInterval(tm); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, cred.join, cred.entrant, cred.participant, cred.host]);

  /* Geöffnet je Ereignis (bleibt über neue Ereignisse und Schlüssel hinweg). */
  const cache = useRef(new Map<string, unknown>());
  const [opened, setOpened] = useState(0);
  /* 2026-12-06 — dazu, wen der Dienst als Absender bestätigt (die Person der Klasse, `Entrant.member`). */
  const evs = useMemo<Ev[]>(() => raw.map((e) => ({
    seq: e.seq, kind: e.kind, at: Date.parse(e.createdAt), plain: parsePlain(e.plain), body: cache.current.get(e.eventId) ?? null, author: e.authorPersonId ?? e.authorSeatId ?? null
  })), [raw, opened]); // eslint-disable-line react-hooks/exhaustive-deps
  const state = useMemo(() => readContest(evs), [evs]);
  /* Das Paar des Gastgebers steht in der Konfiguration — erst wenn sie offen ist, öffnen sich Anmeldungen und Antworten. */
  const hostPrivate = state.config?.hostPrivate ?? null;
  useEffect(() => {
    void (async () => {
      let changed = false;
      const priv = hostPrivate === null ? null : fromBase64Url(hostPrivate);
      for (const e of raw) {
        if (e.sealed === null || cache.current.has(e.eventId)) continue;
        let body: unknown = null;
        try {
          const blob = fromBase64Url(e.sealed);
          if (blob[0] === 3) body = priv === null ? null : await openFromHost(priv, e.eventId, blob).catch(() => null);
          else body = await openEvent({ ...e, plain: null }, { session: (epoch) => keys.get(epoch) });
        } catch { body = null; }
        if (body !== null) { cache.current.set(e.eventId, body); changed = true; }
      }
      if (changed) setOpened((n) => n + 1);
      setDecodedLength(raw.length);
    })();
  }, [raw, keys, hostPrivate]);

  return { state, raw, session, pulse, heardAt: heard.current, failing, realtime, ready: caughtUp && decodedLength === raw.length, gone, poke: () => conn.current?.poke() };
}

/** Die Karten einer Konfiguration, wie die Baza sie jetzt hat (fehlende fallen weg). */
export function deckOf(config: ContestConfig | null, byKey: ReadonlyMap<string, Card>): Card[] {
  return config === null ? [] : config.cards.map((k) => byKey.get(k)).filter((c): c is Card => c !== undefined);
}

export const isContestMeta = (plain: string | null): boolean => { const p = parsePlain(plain); return isObject(p) && p.contest === 1; };
