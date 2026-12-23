/**
 * 2026-12-23 (P0.6, PEOPLE-AND-GROUPS.md §14.6) — DER LINK EINER GEFÜHRTEN SITZUNG, rein gerechnet (geprüft in
 * `scripts/app-session-link-check.mjs`): wie lange er lebt, die Runde seines Geheimnisses, was der Gastgeber sieht.
 *
 * <code>
 *   Zeit      15 min bis 4 h, ohne Wahl 2 h — beim Anlegen gewählt (`joinMinutes`), nie verlängert; die Grenze legt der Dienst fest
 *   Runde 0   das Geheimnis genau wie bisher: aus dem Sitzungsschlüssel (`live.ts` `joinSecretOfKey`)
 *   Runde n   aus dem BEREICHSSCHLÜSSEL der Epoche der Sitzung — den Sitzungsschlüssel trägt jeder Link hinter der Raute (`k=`):
 *             wer den alten Link hat, könnte aus ihm sonst den neuen ausrechnen. Jedes Gerät des Gastgebers rechnet dasselbe.
 *   Ende      „Zakończ link": Link und Code enden jetzt, die Sitzung geht für ihre Mitglieder weiter; „Nowy link": die nächste Runde,
 *             ein neuer Code, ein neues Ende (`SessionLinkPanel.tsx`)
 * </code>
 *
 * Der Dienst kennt nur den Abdruck des Geheimnisses (`Cogita.Session.cs`, `JoinInfo`, dieselben Bytes in `SessionLinkChecks`).
 */

import { derive, sha256, toBase64Url } from '../core/crypto';
import type { SessionRow } from './live';

/** Die Zeiten zur Wahl, in Minuten. */
export const JOIN_MINUTES = [15, 30, 60, 120, 180, 240] as const;
/** Ohne Wahl: zwei Stunden. */
export const DEFAULT_JOIN_MINUTES = 120;

/** Eine Zeit in die Grenzen der Wahl gelegt (der Dienst tut dasselbe; die eine Grenze von 4 h steht dort). */
export function clampJoinMinutes(m: unknown): number {
  const n = typeof m === 'number' && Number.isFinite(m) ? Math.round(m) : DEFAULT_JOIN_MINUTES;
  return Math.min(JOIN_MINUTES[JOIN_MINUTES.length - 1], Math.max(JOIN_MINUTES[0], n));
}

/** Eine gespeicherte Wahl (ein Entwurf einer Stundenplanung) — nur eine der angebotenen Zeiten, sonst keine. */
export const readJoinMinutes = (raw: unknown): number | undefined => (JOIN_MINUTES as readonly unknown[]).includes(raw) ? (raw as number) : undefined;

/** Was der Dienst seit 2026-12-23 über den Link sagt. Ein älterer Dienst schickt beides nicht (`undefined`). */
export interface LinkFacts {
  /** Bis wann Link und Code gelten; `null`: kein Link, oder eine Sitzung von vorher, bis der Takt ihr ein Ende gibt. */
  readonly joinUntil?: string | null;
  /** Die Runde des Geheimnisses — nur für den Gastgeber. */
  readonly joinRound?: number | null;
}

export type LinkRow = SessionRow & LinkFacts;

/** Die Runde, aus der das Geheimnis jetzt kommt (0: wie bisher). */
export const linkRound = (row: LinkFacts): number => (typeof row.joinRound === 'number' && row.joinRound > 0 ? Math.floor(row.joinRound) : 0);

/** Woraus das Geheimnis einer Runde abgeleitet wird — Runde 0 genau wie bisher. */
export const roundInfo = (sessionId: string, round: number): string =>
  round <= 0 ? `recreatio:v1:cogita-session-join:${sessionId}` : `recreatio:v1:cogita-session-join:${sessionId}:${round}`;

/** Die Schlüssel, aus denen ein Gerät des Gastgebers das Geheimnis rechnet: der Sitzung (Runde 0) und des Bereichs in der Epoche der Sitzung (später). */
export interface LinkKeys {
  readonly session: Uint8Array;
  readonly area?: Uint8Array | null;
}

/** Das Geheimnis einer Runde — `null`: dieses Gerät hat den Schlüssel dafür nicht. */
export async function roundSecret(sessionId: string, round: number, keys: LinkKeys): Promise<string | null> {
  const key = round <= 0 ? keys.session : keys.area;
  if (key === undefined || key === null) return null;
  return toBase64Url(await derive(key, roundInfo(sessionId, round), 24));
}

/** Der Abdruck, den der Dienst kennt. */
export const hashOfSecret = async (secret: string): Promise<string> => toBase64Url(await sha256(secret));

/**
 * DAS GEHEIMNIS FÜR DEN LINK auf diesem Gerät — nur, wenn sein Abdruck der der Sitzung ist: das der jetzigen Runde, sonst (ältere
 * Sitzungen, Runde 0, ein zufälliges Geheimnis) ein gemerktes oder weitergegebenes. `null`: hier lässt sich der Link nicht zeigen.
 */
export async function linkSecretFor(row: Pick<LinkRow, 'sessionId' | 'joinHash' | 'joinRound'>, keys: LinkKeys, others: readonly unknown[] = []): Promise<string | null> {
  const hash = row.joinHash;
  if (hash === undefined || hash === null) return null;
  const derived = await roundSecret(row.sessionId, linkRound(row), keys);
  if (derived !== null && (await hashOfSecret(derived)) === hash) return derived;
  for (const other of others) if (typeof other === 'string' && other !== '' && (await hashOfSecret(other)) === hash) return other;
  return null;
}

/**
 * WIE ES UM DEN LINK STEHT — `none`: die Sitzung hat keinen (oder ist vorübergehend, 0147: ihr festes Ende gilt); `unknown`: ein Dienst
 * von vorher sagt nichts dazu (keine Knöpfe); `open` bis `until` (`null`: noch ohne Ende); `ended` seit `at`.
 */
export type LinkState =
  | { readonly kind: 'none' }
  | { readonly kind: 'unknown' }
  | { readonly kind: 'open'; readonly until: Date | null }
  | { readonly kind: 'ended'; readonly at: Date };

export function linkState(row: Pick<LinkRow, 'joinable' | 'hostRoleId' | 'state'> & LinkFacts, now: number): LinkState {
  if (!row.joinable || row.hostRoleId === null || row.state === 'closed') return { kind: 'none' };
  if (row.joinUntil === undefined) return { kind: 'unknown' };
  if (row.joinUntil === null) return { kind: 'open', until: null };
  const until = new Date(row.joinUntil);
  if (Number.isNaN(until.getTime())) return { kind: 'unknown' };
  return until.getTime() > now ? { kind: 'open', until } : { kind: 'ended', at: until };
}

/**
 * Die neueste Zeile, wie sie der Gastgeber sieht (mit Code, Abdruck und Runde): der Hub schickt nach einer Zustandsänderung allen
 * dieselbe Zeile OHNE sie — die zählt hier nicht. Die höhere Runde gewinnt, dann die jüngere Änderung.
 */
export function hostRowOf<R extends Pick<LinkRow, 'host' | 'updatedAt'> & LinkFacts>(rows: readonly (R | null | undefined)[]): R | null {
  let best: R | null = null;
  /* Zeiten mit verschiedenem Versatz (der SQL Server schreibt seine Ortszeit): als Zeitpunkte vergleichen, nicht als Text. */
  const at = (r: R) => Date.parse(r.updatedAt) || 0;
  for (const r of rows) {
    if (r === null || r === undefined || !r.host) continue;
    if (best === null || linkRound(r) > linkRound(best) || (linkRound(r) === linkRound(best) && at(r) > at(best))) best = r;
  }
  return best;
}
