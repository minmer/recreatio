/**
 * 2026-12-21 — ZAWODY OHNE KONTO (`backend/Api/Cogita/Cogita.Temporary.cs`): wer eine Seite mit einer vorbereiteten Sitzung besucht,
 * lädt eine Gruppe ein.
 *
 * <code>
 *   der Schlüssel der Sitzung   zufällig, in diesem Browser gemacht; die Gruppe bekommt ihn mit dem QR (hinter der Raute) oder — mit
 *                               dem Code — verpackt für ihr Gerät. Der Dienst sieht ihn nie
 *   das Geheimnis des Gastgebers  wer führt, weist sich damit aus; der Dienst hält nur seinen Abdruck
 *   zwei Stunden                danach löscht der Dienst alles
 *   eine neue                   nennt die vorige: sie ist damit gelöscht
 * </code>
 *
 * Behalten wird sie in diesem Browser je Baustein (`localStorage`), damit ein Neuladen die Gruppe nicht verliert.
 */

import { fromBase64Url, KEY_SIZE, sha256, toBase64Url } from '../../core/crypto';
import { newId } from '../../core/ids';
import { call } from '../../core/session';
import type { LiveRules } from '../rules';
import { joinSecretOfKey, sealTitle, type SessionRow } from '../live';
import { newP256, postHost } from './contestApi';
import type { ContestConfig, ContestMode, ContestTheme } from './contestModel';

export interface TemporaryGame {
  readonly row: SessionRow;
  /** Das Geheimnis dessen, der führt. */
  readonly host: string;
  /** Der Schlüssel der Sitzung (Base64url). */
  readonly key: string;
  /** Der Same der Fragen — nach dem Neuladen rechnen sich dieselben Aufgaben. */
  readonly seed: string;
}

export interface NewTemporary {
  readonly moduleId: string;
  readonly libraryId: string;
  readonly title: string;
  readonly mode: ContestMode;
  readonly rules: LiveRules;
  readonly theme: ContestTheme;
  readonly cards: readonly string[];
  readonly raceSeconds: number;
  readonly seed: string;
  /** Die vorige dieses Browsers — sie wird gelöscht, sobald die neue steht. */
  readonly previous: TemporaryGame | null;
}

const random = (bytes: number): string => toBase64Url(crypto.getRandomValues(new Uint8Array(bytes)));
const hashOf = async (secret: string): Promise<string> => toBase64Url(await sha256(secret));

export async function createTemporary(input: NewTemporary): Promise<TemporaryGame> {
  const sessionId = newId();
  const key = crypto.getRandomValues(new Uint8Array(KEY_SIZE));
  const host = random(32);
  const pair = await newP256();
  const row = await call<SessionRow>('/cogita/play', {
    method: 'POST',
    body: JSON.stringify({
      sessionId, moduleId: input.moduleId, libraryId: input.libraryId, titleSealed: await sealTitle(key, sessionId, input.title),
      hostHash: await hashOf(host), joinHash: await hashOf(await joinSecretOfKey(key, sessionId)),
      previousId: input.previous?.row.sessionId ?? null, previousHost: input.previous?.host ?? null
    })
  });
  const config: ContestConfig = {
    v: 1, title: input.title, mode: input.mode, rules: input.rules, theme: input.theme, libraryId: input.libraryId, viewKey: '', towers: [],
    cards: input.cards, order: 'random', raceSeconds: input.raceSeconds, hostPublic: pair.publicKey, hostPrivate: pair.privateKey
  };
  const meta = { contest: 1, hostPublic: pair.publicKey, mode: input.mode, theme: input.theme, total: input.cards.length, library: input.libraryId };
  const game: TemporaryGame = { row, host, key: toBase64Url(key), seed: input.seed };
  try {
    await postHost(sessionId, key, row.epoch, [{ kind: 'config', body: config }, { kind: 'meta', plain: meta }], { host });
  } catch (e) {
    /* Eine Sitzung ohne Fragen nützt niemandem. */
    await endTemporary(game).catch(() => undefined);
    throw e;
  }
  return game;
}

/** Beenden und löschen — für alle, die dabei sind. */
export const endTemporary = (game: TemporaryGame): Promise<unknown> =>
  call(`/cogita/play/${encodeURIComponent(game.row.sessionId)}`, { method: 'DELETE' }, { 'X-Cogita-Host': game.host });

export const keysOf = (game: TemporaryGame): ReadonlyMap<number, Uint8Array> => new Map([[game.row.epoch, fromBase64Url(game.key)]]);

export const secondsLeftOf = (game: TemporaryGame, now: number): number => Math.max(0, Math.floor(((game.row.endsAt === null ? 0 : Date.parse(game.row.endsAt)) - now) / 1000));

/* -- In diesem Browser ------------------------------------------------------------------------------------------------------ */

const slot = (moduleId: string) => `recreatio:cogita:play:${moduleId}`;
const memory = new Map<string, TemporaryGame>();

export function keepGame(moduleId: string, game: TemporaryGame | null): void {
  if (game === null) memory.delete(moduleId); else memory.set(moduleId, game);
  try { if (game === null) localStorage.removeItem(slot(moduleId)); else localStorage.setItem(slot(moduleId), JSON.stringify(game)); } catch { /* nur jetzt */ }
}

/** Die offene Sitzung dieses Bausteins — `null`: keine, unlesbar oder über ihre Zeit. */
export function keptGame(moduleId: string, now: number): TemporaryGame | null {
  let game = memory.get(moduleId) ?? null;
  try {
    const raw = localStorage.getItem(slot(moduleId));
    if (raw !== null) { const g = JSON.parse(raw) as TemporaryGame; if (typeof g?.host === 'string' && typeof g.key === 'string' && typeof g.row?.sessionId === 'string') game = g; }
  } catch { /* nur im Speicher */ }
  return game !== null && secondsLeftOf(game, now) > 0 ? game : null;
}
