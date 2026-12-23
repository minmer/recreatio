/**
 * 2026-12-06 (Eigentümer: „keine parallele Struktur") — DIE EINE STELLE, AN DER EINE SITZUNG ENTSTEHT. Bis dahin legten die
 * Sitzungen, die Zawody und die Stunden (Zadanie, Einheit, geführte Stunde) je auf eigene Weise an: Schlüssel des Bereichs holen,
 * Sitzung anlegen, Geheimnis merken, Einstellung versiegeln, die offene Hälfte schreiben, den Plätzen den Schlüssel geben.
 *
 * <code>
 *   1. der Schlüssel des Bereichs (die neueste Epoche) → der Schlüssel der Sitzung (`live.ts` `createSession`)
 *   2. das Geheimnis des Links (aus dem Sitzungsschlüssel, gemerkt in diesem Browser)
 *   3. `config` versiegelt, `meta` offen — das erste, was im Strom steht
 *   4. die Plätze des Bereichs (Menschen ohne Konto) bekommen den Schlüssel verpackt (`deliver`, Vorgabe ja)
 *   5. `state`: gleich in einen Zustand (eine Planung `paused`, die geführte Stunde `running`) — sonst wartet sie (`lobby`)
 * </code>
 */

import { myEpochKeys } from '../areas/area';
import { t } from '../core/i18n';
import { newId } from '../core/ids';
import type { Me } from '../core/me';
import { createSession, deliverSessionKeys, postEvents, rememberSecret, sealForSession, sessionKeyOf, setSessionState, type SessionKind, type SessionRow } from './live';
import { clampJoinMinutes } from './sessionLink';
import type { CogitaLibrary } from './store';

/** Wer leitet: die eigene Person (wie bei jeder Sitzung). */
export const hostOf = (me: Me) => me.roles.find((r) => r.kind === 'person') ?? me.person;

export interface SessionSpec {
  readonly areaId: string;
  readonly kind: SessionKind;
  readonly title: string;
  readonly joinLink: boolean;
  readonly joinCode: boolean;
  readonly endsAt?: string | null;
  /** Den Plätzen des Bereichs den Schlüssel geben (Vorgabe ja). */
  readonly deliver?: boolean;
  /** Gleich in diesen Zustand (sonst `lobby`). */
  readonly state?: 'running' | 'paused';
  /** 2026-12-23 (§14.6) — wie lange Link und Code leben (15–240 Minuten); fehlt: 2 h, so legt es der Dienst fest. */
  readonly joinMinutes?: number;
}

/** EINE SITZUNG ANLEGEN — gibt die Zeile zurück (mit dem Zustand, in den sie gesetzt wurde). */
export async function createSessionFrom(lib: CogitaLibrary, me: Me, spec: SessionSpec, config: unknown, meta: unknown): Promise<SessionRow> {
  const keys = await myEpochKeys(me.ring, spec.areaId);
  if (keys.size === 0) throw new Error(t('cogitaViewsStats.sess.noAreaKey'));
  const epoch = Math.max(...keys.keys());
  const areaKey = keys.get(epoch)!;
  /*
    2026-12-23 (§14.6) — `joinMinutes`: die Zeit des Links. Als Wert (nicht als Literal) übergeben: `createSession` (`live.ts`) nimmt das
    Feld mit, sobald es dort steht (die Hauptsitzung trägt es nach); bis dahin gibt der Dienst die Vorgabe von 2 h.
  */
  const input = {
    areaId: spec.areaId, libraryId: lib.libraryId, kind: spec.kind, epoch, title: spec.title, hostRoleId: hostOf(me).id,
    joinLink: spec.joinLink, joinCode: spec.joinCode, endsAt: spec.endsAt ?? null, pagePath: lib.settings().joinPage ?? null,
    ...(spec.joinMinutes === undefined || !(spec.joinLink || spec.joinCode) ? {} : { joinMinutes: clampJoinMinutes(spec.joinMinutes) })
  };
  const made = await createSession(input, areaKey);
  if (made.secret !== null) rememberSecret(made.session.sessionId, made.secret);
  const eventId = newId();
  await postEvents(made.session.sessionId, [
    { eventId, kind: 'config', epoch, sealed: await sealForSession(made.key, eventId, config) },
    { eventId: newId(), kind: 'meta', epoch, plain: JSON.stringify(meta) }
  ]);
  let row = made.session;
  if (spec.state !== undefined) { await setSessionState(row.sessionId, spec.state); row = { ...row, state: spec.state }; }
  /* Plätze des Bereichs (Menschen ohne Konto, vorgestellt über einen Link) lesen die Sitzung mit ihrem verpackten Schlüssel. */
  if (spec.deliver === false) return row;
  const sessionKeys = new Map<number, Uint8Array>();
  for (const [e, key] of keys) sessionKeys.set(e, await sessionKeyOf(key, row.sessionId, e));
  await deliverSessionKeys(row.sessionId, sessionKeys, hostOf(me).id).catch(() => 0);
  return row;
}
