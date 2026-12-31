/**
 * WER ICH BIN, für die persönlichen Teile (Kalender, Aufgaben): der offene
 * Schlüsselbund, meine Personen und Rollen mit ihren Namen, und die Person,
 * in deren Namen ich eintrage.
 *
 * <b>Die Person, nicht das Konto.</b> Das Konto hält nur Personen und bekommt
 * nichts (0040); ein privater Termin gehört der ersten Person — der, die man
 * beim Anlegen des Kontos bekommen hat.
 */

import { useEffect, useState } from 'react';

import type { Ring, SealedRole } from './keys';
import { keptFirst, type From } from './copies';
import { keysFor } from './ringOf';
import { myRoleNames, sameNames } from '../roles/roleNames';
import { whoIsThere, whoNow, type Who } from './session';

export interface Me {
  readonly ring: Ring;
  /** Alles, was ich halte — ausser dem Konto selbst. */
  readonly roles: readonly SealedRole[];
  readonly person: SealedRole;
  readonly names: ReadonlyMap<string, string>;
}

/**
 * Wer angemeldet ist — für Stellen, denen es niemand hereinreicht (ein Baustein
 * auf einer Seite, die Felder eines Bausteins). `given`: schon bekannt, dann
 * dieser. `undefined`: wird noch nachgesehen.
 */
export function useWho(given?: Who | null): Who | null | undefined {
  const [found, setFound] = useState<Who | null | undefined>(given);
  useEffect(() => {
    if (given !== undefined) { setFound(given); return undefined; }
    let alive = true;
    /* 2026-12-20 — der Rahmen der App weiss es meist schon: dann keine Frage, und nichts wartet. */
    const here = whoNow();
    if (here !== null) { setFound(here); return undefined; }
    void whoIsThere().then((one) => { if (alive) setFound(one); }).catch(() => { if (alive) setFound(null); });
    return () => { alive = false; };
  }, [given]);
  return found;
}

/** Dasselbe einmal, ausserhalb einer Ansicht. */
export const loadMe = (who: Who): Promise<Me | null> => meOf(who, 'kept').catch(() => meOf(who, 'service'));

/** Dasselbe, wie der Dienst es jetzt sagt: wer eben erst dazukam, hat noch nichts davon auf dem Gerät. */
export const loadMeNow = (who: Who): Promise<Me | null> => meOf(who, 'service');

async function meOf(who: Who, from: From): Promise<Me | null> {
  const { ring, graph } = await keysFor(who, from);
  if (ring === null) return null;
  const roles = graph.roles.filter((r) => r.kind !== 'account' && ring.has(r.id));
  const person = roles.find((r) => r.kind === 'person') ?? null;
  if (person === null) return null;
  const names = await myRoleNames(who, from).catch(() => new Map<string, string>());
  return { ring, roles, person, names };
}

/** `undefined`: wird geholt. `null`: der Schlüssel ist zu (die Karte fragt nach dem Passwort) oder es gibt keine Person. */
/** `who` darf fehlen (0058: ein Baustein auf einer Seite weiss nicht, ob jemand angemeldet ist) — dann `null`. */
export function useMe(who: Who | null | undefined): Me | null | undefined {
  const [me, setMe] = useState<Me | null | undefined>(undefined);

  useEffect(() => {
    if (who == null) return undefined;
    let alive = true;
    /* 2026-12-20 — zuerst, was dieses Gerät behielt, dann der Dienst; sagt er dasselbe, bleibt es dasselbe `Me` (nichts lädt neu). */
    void keptFirst((from) => meOf(who, from), (next) => {
      if (alive) setMe((had) => (had != null && next !== null && had.ring === next.ring && sameNames(had.names, next.names) ? had : next));
    }).catch(() => { if (alive) setMe(null); });
    return () => { alive = false; };
  }, [who]);

  return who === null ? null : me;
}
