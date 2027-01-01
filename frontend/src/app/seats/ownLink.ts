/**
 * 2026-12-31 (0171, documentation/recreatio/DECISIONS.md R30) — THE PERSONAL LINK BELONGS TO THE PERSON: a link that only they have, in place of the one
 * they opened.
 *
 * <b>No way in may be lost.</b> The new link is made here and KEPT here before the service is asked (`keepNext`, read back). Whatever happens then (the
 * answer is lost, the tab is closed), one of the two links is in force and this browser has both: `settleNext` finds out which. Asked twice with the
 * same new link, the service says yes twice. A browser that keeps nothing changes nothing.
 *
 * <b>Two tabs</b> take turns (`navigator.locks`), and the second one finds what the first has made. A second device with the old link stands before a closed
 * door and is told so (`LinkArrival.tsx`); with an account it has the new one by itself (`accountSeats.ts`).
 *
 * <b>Nothing happens by itself.</b> A link is taken over by a press only: a messenger that previews it, or a page that loads twice, uses nothing up.
 */

import { fromBase64Url, open, seal, sha256, toBase64Url } from '../core/crypto';
import { t } from '../core/i18n';
import { call, WorkspaceError } from '../core/session';
import { loadSeatChats, seatIdentity } from './seatChat';
import type { SeatChallenge } from './seatCheck';
import { newLink, rotateSeat, seatAad, seatPath, sealForHolder, sealNamed, type Link } from './seat';
import {
  accountOf, announceSeats, freshNow, keepNext, keysHere, keyTextOf, dropNext, markReplaced, nextOf, noteEnded, noteSeat, recall, remember, successorOf, underOf,
  type NextLink, type ReplacedWhy
} from './seatKeep';

/* -- What the service says of a link ---------------------------------------------------------------------------------- */

/** `leader`: whoever leads made a new one. `first`: the first opening. `person`, `account`: the person themselves. */
export type LinkEvent = 'leader' | 'first' | 'person' | 'account';
/** … and what happened to the accounts: one was connected, let the place go, was taken away, or came back after that with a new link. `claim`: `sayNotMe`. */
export type NoteEvent = LinkEvent | 'connect' | 'letgo' | 'away' | 'back' | 'claim';
export interface LinkNote {
  readonly kind: NoteEvent;
  readonly at: string;
  /** Which role did it, as the service has checked it, and its name under the key of the place (`seat.ts` `openNamed`). `about`: whose account was taken away. */
  readonly byRoleId?: string | null;
  readonly bySealed: string | null;
  readonly aboutRoleId?: string | null;
  readonly aboutSealed?: string | null;
  readonly signed: boolean;
}

/** An account that holds the place (R36). `leads`: whoever has it leads the group of the place. */
export interface PlaceAccount {
  readonly roleId: string;
  readonly person: boolean;
  readonly since: string;
  readonly nameSealed: string | null;
  readonly leads: boolean;
  readonly wrapPublicKey: string;
}
/** With a new link: who goes with the old one, and who stays and gets the new one at once. */
export interface StayOrGo { readonly away: readonly string[]; readonly stay: readonly PlaceAccount[] }
export const EVERYBODY_STAYS: StayOrGo = { away: [], stay: [] };
export const stayOrGo = async (seatId: string, choice: StayOrGo, link: Link, under: string | null): Promise<{ away: readonly string[]; copies: readonly { roleId: string; linkSealed: string }[] }> => ({
  away: choice.away,
  copies: await Promise.all(choice.stay.filter((one) => one.person).map(async (one) => ({ roleId: one.roleId, linkSealed: await sealForHolder(seatId, one.wrapPublicKey, link, under) })))
});

export interface LinkHere {
  readonly ready: true;
  readonly seatId: string;
  /** `own`: only the person has it. `known`: from before. `asks`: its first questions wait. `handed`: waits to be taken over. */
  readonly state: 'own' | 'known' | 'asks' | 'handed';
  readonly verify: SeatChallenge['verify'] | null;
  /** The key of the place under the key of the link; only of one that waits to be taken over and asks nothing (any more). */
  readonly seatKeySealed: string | null;
  readonly ownAt: string | null;
  /** Somebody besides the person could have read it. */
  readonly exposed: boolean;
  /** A person holds the place with an account. */
  readonly held: boolean;
  readonly holders?: readonly PlaceAccount[];
  readonly learnOnly: boolean;
  readonly notes: readonly LinkNote[];
  /** R36 — since when two say that the place is theirs. `waits`: a link that whoever leads made waits beside this one. */
  readonly claimedAt?: string | null;
  readonly waits?: boolean;
}
/**
 * `held`: an account holds the place; so the advice that helps is another one. `claimed`: two say that it is theirs, and whoever leads can help all the same.
 * `maySay`: with this link that can be said (`sayNotMe`).
 */
export interface LinkEnded { readonly ready: true; readonly state: 'ended'; readonly kind: LinkEvent | 'back'; readonly at: string; readonly held?: boolean; readonly claimed?: boolean; readonly maySay?: boolean }
export type LinkState = LinkHere | LinkEnded | { readonly ready: false };

/** Looks and uses nothing up. */
export const linkState = (token: string): Promise<LinkState> => call(`/seat/${encodeURIComponent(token)}/link`, { method: 'GET' });

/** "That was not me", with a link that ended: marks the place, so that whoever leads can make a new link there. Opens nothing. */
export const sayNotMe = (token: string): Promise<unknown> => call(`/seat/${encodeURIComponent(token)}/claim`, { method: 'POST', body: '{}' });

/* -- Making one's own --------------------------------------------------------------------------------------------------- */

/** This browser keeps nothing (its storage is off): then a new link would be lost, and the one that works stays. */
export class KeepsNothing extends WorkspaceError {
  constructor() { super(t('seats.own.keepsNothing')); }
}

/** One after the other over all tabs of this browser. Where there are no locks, the service decides: only one of two can take the place of a link. */
const inTurn = <T>(token: string, work: () => Promise<T>): Promise<T> => {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  return locks === undefined ? work() : locks.request(`recreatio-seat-link:${token}`, work) as Promise<T>;
};

/** What the service said for certain: the old link is not in force. Not a missing network, not a fault: then nobody knows, and both stay. */
const refused = (e: unknown): boolean => {
  const code = e instanceof WorkspaceError ? (e.detail as { readonly code?: unknown } | null)?.code : undefined;
  return code === 'link-ended' || code === 'handed';
};

/** The new link is in force: kept with the others, the old one put aside, and the page that stands on it goes on with the new one. */
function inForce(next: NextLink, why: ReplacedWhy, seatId: string | null): Link {
  const { from, token, key, under } = next, account = accountOf(from);
  remember(token, fromBase64Url(key), under, account ?? undefined);
  if (seatId !== null) noteSeat(token, seatId);
  /* Only when it can be read back: until then the note of before keeps it. */
  if (keyTextOf(token) === key) keepNext({ ...next, key: '', done: true });
  noteEnded(from);
  markReplaced(token, why);
  freshNow(from, token);
  if (typeof window !== 'undefined' && window.location.hash.includes(encodeURIComponent(from))) window.location.hash = seatPath({ token, key }, under);
  announceSeats();
  return { token, key };
}

/** An identity that still lies under the key of a link (before 2026-11-25) is put under the key of the place first; else it would be lost with that link. */
export async function identityFirst(token: string, seatId: string, seatKey: Uint8Array): Promise<void> {
  const { identity } = await loadSeatChats(token);
  if (identity !== null) await seatIdentity(token, seatId, seatKey, identity, keysHere());
}

/**
 * A LINK THAT ONLY I HAVE, in place of `token` (one in use, or one that was handed over). `way` `rotate`: after a correction (`forms/Submission.tsx`), which a
 * service of before knows as well.
 */
export function takeLink(token: string, seatId: string, seatKey: Uint8Array, options: { readonly handed?: boolean; readonly way?: 'take' | 'rotate'; readonly why?: ReplacedWhy; readonly accounts?: StayOrGo } = {}): Promise<Link> {
  const why = options.why ?? 'own';
  return inTurn(token, async () => {
    const made = successorOf(token);
    if (made !== null) return made;
    if (options.handed !== true) await identityFirst(token, seatId, seatKey);

    const waits = nextOf(token), fresh = newLink();
    const next: NextLink = waits !== null && !waits.done ? waits : { from: token, token: fresh.link.token, key: fresh.link.key, under: underOf(token), at: Date.now(), done: false };
    if (next !== waits && !keepNext(next)) throw new KeepsNothing();

    const link = { token: next.token, key: next.key }, key = fromBase64Url(next.key);
    try {
      if (options.way === 'rotate') await rotateSeat(token, seatId, seatKey, { link, key });
      else {
        /* Whoever takes an account away says who they are, if they are signed in: the note names them. */
        const by = (options.accounts?.away.length ?? 0) === 0 ? null : await import('./handLink').then((m) => m.myself());
        await call(`/seat/${encodeURIComponent(token)}/take`, {
          method: 'POST',
          body: JSON.stringify({ ...(by === null ? {} : { roleId: by.roleId, bySealed: await sealNamed(seatKey, seatId, by) }), tokenSha256: toBase64Url(await sha256(link.token)), seatKeySealed: toBase64Url(await seal(key, seatAad(seatId), seatKey)), ...await stayOrGo(seatId, options.accounts ?? EVERYBODY_STAYS, link, next.under) })
        });
      }
    } catch (e) {
      if (refused(e)) dropNext(token);
      throw e;
    }
    const mine = inForce(next, why, seatId);
    /* Whose account holds this place finds it on their other devices again. */
    void import('./accountSeats').then((m) => m.keepWithAccount(mine.token)).catch(() => undefined);
    return mine;
  });
}

/**
 * A NEW LINK WAS KEPT, AND NOBODY KNOWS WHETHER IT CAME INTO FORCE (the answer was lost): the service is asked about the new one. Back: the link in force in
 * place of `token`, or `null`: there is none, or it cannot be asked now.
 */
export async function settleNext(token: string): Promise<Link | null> {
  const made = successorOf(token);
  if (made !== null) return made;
  const next = nextOf(token);
  if (next === null || next.done) return null;
  const said = await linkState(next.token).catch(() => null);
  return said === null || !said.ready || said.state === 'ended' ? null : inForce(next, 'own', said.seatId);
}

/** The page stands on a link that has another one in its place (made in another tab, or before the answer was lost): it goes on with that one. */
export async function followNext(token: string): Promise<boolean> {
  const next = await settleNext(token);
  if (next === null) return false;
  noteEnded(token);
  freshNow(token, next.token);
  if (typeof window !== 'undefined' && window.location.hash.includes(encodeURIComponent(token))) window.location.hash = seatPath(next, underOf(next.token));
  announceSeats();
  return true;
}

/** The key of a place whose link was handed over and waits, with the key of that link. `null`: it does not fit (cut off while copying). */
export async function openHanded(token: string, here: Pick<LinkHere, 'seatId' | 'seatKeySealed'>): Promise<Uint8Array | null> {
  const key = recall(token);
  if (key === null || here.seatKeySealed === null) return null;
  try { return await open(key, seatAad(here.seatId), fromBase64Url(here.seatKeySealed)); } catch { return null; }
}
