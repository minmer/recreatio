/**
 * 2026-12-31 (0171, DECISIONS.md R33) — THE PLACES OF AN ACCOUNT, ON EVERY DEVICE OF IT.
 *
 * Whoever connected a place with their account no longer needs the link: the account keeps the one in use, sealed for the person alone
 * (`seat.ts` `sealForHolder`). Here it is laid beside the links this browser holds, so the place opens as if its link had been opened, with all that was
 * learned with it. What came this way leaves with the account (`seatKeep.ts` `forgetAccountSeats`).
 *
 * The other way round, too: a link that works here and that the account does not have yet (connected before this step, or made anew) is given to it. Only
 * for a place this person holds already; nothing is ever connected here.
 */

import { forgetOnLeaving } from '../core/leaving';
import { fromBase64Url, seal, sha256, toBase64Url, unwrapKey } from '../core/crypto';
import type { Ring } from '../core/keys';
import { keysFor } from '../core/ringOf';
import { call, whoIsThere, type Who } from '../core/session';
import { EVERYBODY_STAYS, identityFirst, linkState, stayOrGo, type LinkNote, type PlaceAccount, type StayOrGo } from './ownLink';
import { loadMySeatRows, openForHolder, sealForHolder, sealNamed, seatAad, type Link, type MySeatRow } from './seat';
import { setGone } from './goneHere';
import {
  accountHere, accountOf, allSeats, announceSeats, forget, forgetAccountSeats, forgetAccountSeatsBut, keepNext, keyTextOf, noteEnded, noteSeat, remember, tokensOf, underOf
} from './seatKeep';

/** Not more of them at once: opening each costs a calculation with the private key. */
const AT_MOST = 40;

let done: { readonly account: string; readonly run: Promise<void> } | null = null;
forgetOnLeaving(() => { done = null; setGone([]); });

/** The places of this account are here (or cannot be asked now; then the next page asks again). Once in a tab. */
export function placesOfAccount(who: Who): Promise<void> {
  accountHere(who.accountId);
  if (forgetAccountSeats(who.accountId)) announceSeats();
  if (done?.account === who.accountId) return done.run;
  const run = bring(who).catch(() => { if (done?.run === run) done = null; });
  done = { account: who.accountId, run };
  return run;
}

/** … of whoever is signed in; nobody: what an account left here goes. */
export async function placesOfWhoever(): Promise<void> {
  const who = await whoIsThere();
  if (who !== null) { await placesOfAccount(who); return; }
  accountHere(null);
  setGone([]);
  if (forgetAccountSeats(null)) announceSeats();
}

async function bring(who: Who): Promise<void> {
  const got = await loadMySeatRows();
  if (got.links !== true) return;
  setGone(got.gone ?? []);
  /* A place this account holds no longer (let go on another device, or taken away) leaves this one too. */
  if (forgetAccountSeatsBut(who.accountId, got.seats.map((one) => one.seatId))) announceSeats();
  if (got.seats.length === 0) return;
  const { graph, ring } = await keysFor(who);
  if (ring === null) { done = null; return; }
  const persons = new Map(graph.roles.filter((r) => r.kind === 'person').map((r) => [r.id.toLowerCase(), r]));
  const mine = got.seats.filter((one) => one.mayRenew === true && persons.has(one.roleId.toLowerCase())).slice(0, AT_MOST);

  await knowSeats(new Set(mine.filter((one) => one.linkSealed == null).map((one) => one.seatId.toLowerCase())));

  let changed = false;
  for (const seat of mine) {
    const had = tokensOf(seat.seatId);
    if (seat.linkSealed == null) {
      const nameSealed = had.length === 0 ? null : await nameUnder(who, seat, () => ring.wrapPrivate(seat.roleId));
      for (const token of had) if (await give(token, seat, persons.get(seat.roleId.toLowerCase())!.wrapPublicKey, nameSealed)) {
        /* … and here it learns its page, if it was opened by its own view. */
        const key = keyTextOf(token);
        if (seat.under != null && key !== null && underOf(token) === null) { remember(token, fromBase64Url(key), seat.under, who.accountId); changed = true; }
        break;
      }
      continue;
    }
    const kept = await openForHolder(seat.seatId, await ring.wrapPrivate(seat.roleId), seat.linkSealed);
    if (kept === null) continue;
    /* Opened by its own view (`#/seat/…`) it is here without its page: then the page would not find it. */
    const under = kept.under ?? seat.under ?? null;
    if (!had.includes(kept.link.token) || (under !== null && underOf(kept.link.token) === null)) {
      remember(kept.link.token, fromBase64Url(kept.link.key), under, who.accountId);
      changed = true;
    }
    noteSeat(kept.link.token, seat.seatId);
    /* The account has the one in force (the service empties its copy whenever the link changes): the others here have ended. */
    for (const token of had) {
      if (token === kept.link.token) continue;
      keepNext({ from: token, token: kept.link.token, key: '', under, at: Date.now(), done: true });
      noteEnded(token);
      changed = true;
    }
  }
  if (changed) announceSeats();

  /* What was learned with them since comes along, where their person said that it was theirs. */
  if (mine.length > 0) {
    const [{ loadMe }, { bringAgain }] = await Promise.all([import('../core/me'), import('../orbis/store/placeAlong')]);
    void loadMe(who).then((me) => (me === null ? undefined : bringAgain(me))).catch(() => undefined);
  }
}

/** A link opened here before this step does not say which place it is. Asked only when the account lacks the link of one of its places. */
async function knowSeats(lacking: ReadonlySet<string>): Promise<void> {
  if (![...lacking].some((id) => tokensOf(id).length === 0)) return;
  for (const token of allSeats()) {
    const said = await linkState(token).catch(() => null);
    if (said === null || !said.ready) continue;
    if (said.state === 'ended') noteEnded(token); else if (said.state !== 'handed') noteSeat(token, said.seatId);
  }
}

async function give(token: string, seat: MySeatRow, wrapPublicKey: string, nameSealed: string | null): Promise<boolean> {
  const key = keyTextOf(token), { seatId, roleId } = seat;
  if (key === null) return false;
  const linkSealed = await sealForHolder(seatId, wrapPublicKey, { token, key }, underOf(token) ?? seat.under ?? null);
  return call<{ kept?: boolean }>(`/seat/${encodeURIComponent(token)}/holder-link`, { method: 'POST', body: JSON.stringify({ roleId, linkSealed, ...(nameSealed === null ? {} : { nameSealed }) }) })
    .then((r) => r.kept === true, () => false);
}

/** R36 — how the person of this account is called, for whoever else opens the place. Without a name it goes on without one. */
async function nameUnder(who: Who, seat: MySeatRow, wrapPrivate: () => Promise<Uint8Array>): Promise<string | null> {
  try {
    const name = (await (await import('../roles/roleNames')).myRoleNames(who)).get(seat.roleId);
    return name === undefined ? null : await sealNamed(await unwrapKey(await wrapPrivate(), seatAad(seat.seatId), fromBase64Url(seat.seatKeySealed)), seat.seatId, { roleId: seat.roleId, name });
  } catch { return null; }
}

/** The places of the account have changed: they are read once more. */
export function placesAnew(who: Who): Promise<void> {
  done = null;
  return placesOfAccount(who);
}

/** The link of a place was just made anew here: if the account of whoever is signed in holds the place, it gets the new one. */
export async function keepWithAccount(token: string): Promise<void> {
  if (keyTextOf(token) === null) return;
  const who = await whoIsThere();
  if (who !== null) await placesAnew(who);
}

/* -- A place this account holds, looked after with the account (`PlaceAccess.tsx`) --------------------------------------------- */

/** A place of the account in hand: its row, its key, the keys of whoever is signed in. */
export interface Holding { readonly who: Who; readonly ring: Ring; readonly seat: MySeatRow; readonly seatKey: Uint8Array; readonly wrapPublicKey: string; readonly person: boolean }

/** `null`: nobody is signed in, or this account does not hold it. `row`: when it is known already. */
export async function holdingOf(seatId: string, row?: MySeatRow): Promise<Holding | null> {
  const who = await whoIsThere();
  if (who === null) return null;
  const seat = row ?? (await loadMySeatRows()).seats.find((one) => one.seatId.toLowerCase() === seatId.toLowerCase());
  if (seat === undefined) return null;
  const { graph, ring } = await keysFor(who), role = graph.roles.find((r) => r.id.toLowerCase() === seat.roleId.toLowerCase());
  if (ring === null || role === undefined) return null;
  const seatKey = await unwrapKey(await ring.wrapPrivate(role.id), seatAad(seat.seatId), fromBase64Url(seat.seatKeySealed));
  return { who, ring, seat, seatKey, wrapPublicKey: role.wrapPublicKey, person: role.kind === 'person' };
}

/** As `ownLink.ts` `LinkHere`, for whoever holds the place and need not have a link. `over`: the place has ended. `waits`: a link that was handed over does. */
export interface HeldState {
  readonly ready: boolean;
  readonly state: 'own' | 'known' | 'over';
  readonly ownAt: string | null;
  readonly waits: boolean;
  readonly exposed: boolean;
  readonly learnOnly: boolean;
  readonly held: boolean;
  readonly claimedAt?: string | null;
  readonly me: string;
  readonly holders: readonly PlaceAccount[];
  readonly notes: readonly LinkNote[];
}
export const stateOfMine = (seatId: string): Promise<HeldState> => call(`/workspace/seat/${encodeURIComponent(seatId)}/link`, { method: 'GET' });

/** The link in force, if the account has it. */
export const linkOfMine = async ({ ring, seat }: Holding): Promise<{ readonly link: Link; readonly under: string | null } | null> => {
  if (seat.linkSealed == null) return null;
  const kept = await openForHolder(seat.seatId, await ring.wrapPrivate(seat.roleId), seat.linkSealed);
  return kept === null ? null : { link: kept.link, under: kept.under ?? seat.under ?? null };
};

/** For a place whose link nobody has here (`PlaceAccess.tsx`): the whole way with the account. Signed by the person who holds it. */
export async function newLinkOfMine(mine: Holding, accounts: StayOrGo = EVERYBODY_STAYS): Promise<{ readonly link: Link; readonly url: string }> {
  const { who, ring, seat, seatKey, wrapPublicKey } = mine, had = tokensOf(seat.seatId);
  /* The page it opens: as the link of this place that is here already, or the one the service names; else the view of the place itself. */
  const under = had.map((token) => underOf(token)).find((one) => one !== null) ?? seat.under ?? null;
  const [{ newLink, seatPath }, { changeCall, changeThing }] = await Promise.all([import('./seat'), import('../roles/change')]);
  for (const token of had) await identityFirst(token, seat.seatId, seatKey).catch(() => undefined);
  const { link, key } = newLink();
  await changeCall(changeThing.seat(seat.seatId), 'link-own', `/workspace/seat/${encodeURIComponent(seat.seatId)}/own-link`, {
    method: 'POST',
    body: JSON.stringify({
      tokenSha256: toBase64Url(await sha256(link.token)), seatKeySealed: toBase64Url(await seal(key, seatAad(seat.seatId), seatKey)),
      roleId: seat.roleId, linkSealed: await sealForHolder(seat.seatId, wrapPublicKey, link, under), ...await stayOrGo(seat.seatId, accounts, link, under)
    })
  }, { signer: ring });
  /* No answer: nothing is lost, the account opens the place without any link and makes another one. */
  await placesAnew(who);
  return { link, url: seatPath(link, under) };
}

/**
 * THIS ACCOUNT LETS THE PLACE GO (R36). `shown`: the link in force that the person has just put away; the service lets nobody go who would be the last with a
 * way in (409 `last-way`). What was learned stays with the place, and what already came along stays with the person.
 */
export async function letGo({ who, ring, seat }: Holding, shown: Link | null): Promise<void> {
  const { changeCall, changeThing } = await import('../roles/change');
  await changeCall(changeThing.seat(seat.seatId), 'link-letgo', `/workspace/seat/${encodeURIComponent(seat.seatId)}/let-go`, {
    method: 'POST', body: JSON.stringify({ roleId: seat.roleId, ...(shown === null ? {} : { tokenSha256: toBase64Url(await sha256(shown.token)) }) })
  }, { signer: ring });
  for (const token of tokensOf(seat.seatId)) if (accountOf(token) === who.accountId) forget(token);
  await import('../orbis/store/placeAlong').then((m) => m.sayYes(seat.seatId, '')).catch(() => undefined);
  announceSeats();
}
