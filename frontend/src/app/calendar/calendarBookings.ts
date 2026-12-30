/**
 * DIE RESERVIERUNGEN IM EIGENEN KALENDER (0057).
 *
 * An einem angebotenen Termin („Spotkanie z księdzem, sobota 9:40") hängt,
 * wer darauf sitzt — die Kandidaten —, wie viel noch frei ist und wer auf
 * ein Ja wartet. Der Kalender zeigt es am Termin selbst; wer den Bereich des
 * Dings führt, entscheidet dort auch gleich.
 *
 * <code>
 *   offers     angebotene Vorkommen im Zeitraum, mit Plätzen und Namen
 *   bookings   frei gewählte Zeiten (ein Haus, ein Saal) im Zeitraum
 *   waiting    was auf ein Ja der Kanzlei wartet — ohne Zeitraum
 * </code>
 *
 * Die Regeln stehen im Dienst (`Bookings.Agenda.cs`) und sind dieselben wie
 * unter „Rezerwacje": Namen sieht, wer den Bereich liest; entscheiden darf,
 * wer darin schreibt (`mayDecide`).
 */

import { openHolderNames } from '../core/holderNames';
import type { Status } from '../bookings/resource';
import { refsOfClaim } from '../bookings/tied';
import { callFrom, type From } from '../core/copies';
import { appLang, fmtDate, t } from '../core/i18n';
import type { PersonRef } from '../people/refs';

export interface BookingResource {
  readonly resourceId: string;
  readonly areaId: string;
  readonly calendarId: string | null;
  readonly name: string;
  readonly kind: string;
  readonly mode: 'offered' | 'open';
  readonly capacity: number;
  readonly approval: 'none' | 'office';
  readonly minPersons: number;
  readonly mayDecide: boolean;
  /** 0169 — may the office say here whose a booking with only a name is? Missing: the service does not know it yet. */
  readonly mayNote?: boolean;
}

export interface HeldClaim {
  readonly claimId: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly status: Status;
  readonly awaits: 'office' | 'host' | null;
  readonly groupId: string;
  /**
   * Der Name, den die Kanzlei dem Platz gab — oder den die Person beim Nehmen
   * mitschickte. 0097: geöffnet von `loadBookings` (er kommt versiegelt).
   */
  readonly name: string | null;
  readonly seatId?: string | null;
  readonly notedSeatId?: string | null;
  readonly notedRoleId?: string | null;
  readonly seatNameSealed?: string | null;
  readonly seatNameEpoch?: number | null;
  readonly seatAreaId?: string | null;
  readonly holderNameSealed?: string | null;
  readonly holderNameEpoch?: number | null;
  readonly holderNameWrapped?: string | null;
  readonly registeredAt: string | null;
  readonly roleId: string | null;
  readonly createdAt: string;
  readonly hosting: boolean;
  readonly hostPending: boolean;
  readonly byOffice: boolean;
  readonly withLink: boolean;
  readonly itemId: string | null;
  readonly occurrenceAt: string | null;
}

export interface AgendaOffer {
  readonly resourceId: string;
  readonly itemId: string;
  readonly occurrenceAt: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly capacity: number;
  readonly taken: number;
  readonly closedBy: 'office' | 'host' | null;
  readonly claims: readonly HeldClaim[];
}

interface ResourceClaim {
  readonly resourceId: string;
  readonly claim: HeldClaim;
}

export interface AgendaBookings {
  readonly resources: readonly BookingResource[];
  readonly offers: readonly AgendaOffer[];
  readonly bookings: readonly ResourceClaim[];
  readonly waiting: readonly ResourceClaim[];
}

export const NO_BOOKINGS: AgendaBookings = { resources: [], offers: [], bookings: [], waiting: [] };

/** Die Reservierungen im Zeitraum — 0097: die Namen kommen versiegelt und werden hier geöffnet. */
export async function loadBookings(from: Date, to: Date, source: From = 'service'): Promise<AgendaBookings> {
  const got = await callFrom<AgendaBookings>(source, `/workspace/agenda/bookings?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`);
  const areaOf = new Map(got.resources.map((r) => [r.resourceId, r.areaId]));
  const openAll = (resourceId: string, claims: readonly HeldClaim[]) => openHolderNames(claims, () => areaOf.get(resourceId));
  return {
    ...got,
    offers: await Promise.all(got.offers.map(async (offer) => ({ ...offer, claims: await openAll(offer.resourceId, offer.claims) }))),
    bookings: await Promise.all(got.bookings.map(async (one) => ({ ...one, claim: (await openAll(one.resourceId, [one.claim]))[0]! }))),
    waiting: await Promise.all(got.waiting.map(async (one) => ({ ...one, claim: (await openAll(one.resourceId, [one.claim]))[0]! })))
  };
}

/** Dieselbe Zeit — die Zeichenketten des Dienstes tragen ihre Zone, verglichen wird der Augenblick. */
export const sameInstant = (a: string, b: string): boolean => new Date(a).getTime() === new Date(b).getTime();

/** Wartet auf ein Ja der Kanzlei — das sind die, um die es hier geht. */
export const waitsForOffice = (claim: HeldClaim): boolean => claim.status === 'pending' && claim.awaits === 'office';

/** Wer darauf sitzt, in Worten — auch ohne Namen findet die Kanzlei ihn. */
/** 2026-12-25 — wer ihn hält: sein Platz und seine Rolle, soweit bekannt (das Fenster der Person verbindet beide). */
export const holderRefs = (claim: HeldClaim): PersonRef[] => refsOfClaim(claim);

export function holderName(claim: HeldClaim): string {
  if (claim.name !== null && claim.name.trim() !== '') return claim.name;
  if (claim.withLink && claim.registeredAt !== null) {
    return t('calendarApp.claim.linkPersonSince', { date: fmtDate(new Date(claim.registeredAt), { day: 'numeric', month: 'short' }, appLang()) });
  }
  return claim.withLink ? t('calendarApp.claim.linkPerson') : t('calendarApp.claim.noName');
}

/** Der Stand eines Anspruchs, kurz. */
export function claimWord(claim: HeldClaim): string {
  if (waitsForOffice(claim)) return t('calendarApp.claim.waiting');
  if (claim.status === 'pending' && claim.awaits === 'host') return t('calendarApp.claim.asksHost');
  if (claim.hostPending) return t('calendarApp.claim.hostPending');
  if (claim.hosting) return t('calendarApp.claim.hosting');
  return claim.byOffice ? t('calendarApp.claim.byOffice') : t('calendarApp.claim.confirmed');
}

/** Wie viele am Termin auf ein Ja der Kanzlei warten. */
export const waitingOn = (offer: AgendaOffer): number => offer.claims.filter(waitsForOffice).length;
