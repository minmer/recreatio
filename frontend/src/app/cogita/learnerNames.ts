/**
 * WIE DIE UCZĄCY SIĘ HEISSEN, deren Antworten in einem Bereich liegen — für die Lehrerin (`Progress.tsx`, COGITA.md §7).
 *
 * An einer Antwort steht nur eine Kennung: ein Platz (ein Mensch aus einem Formular oder einem Link) oder eine Rolle (ein
 * Konto). Der Name steht dort, wo der Mensch ist:
 *
 * <code>
 *   ein „Bereich der Person" (virtueller Bereich, 0120)   beim Formular dahinter — am Platz, sonst in den Antworten
 *                                                         (`forms/formSeatNames.ts`)
 *   sonst                                                 im Bereich der Antworten, in den Bereichen darüber (die Uczący się
 *                                                         eines Kurses schicken in den Bereich seiner Prowadzący darin), im
 *                                                         Bereich der Baza und in dem, den ihre Ustawienia nennen
 * </code>
 *
 * Gefragt wird, solange jemand ohne Namen ist. 2026-12-20 (Eigentümer: „link the names to the Cogita private area"): die
 * Suche vom 2026-12-06 kannte nur den Bereich des Formulars — die Plätze stehen aber im Bereich der NAMENSFRAGE, und ein
 * Formular mit mehreren Antwortbereichen hat dort keinen. Da stand „Person b78c".
 */

import { loadAreas, type AreaRow } from '../areas/area';
import { areaKeys, loadAreaNames, openNames } from '../chat/chat';
import type { Me } from '../core/me';
import { virtualSeatNames } from '../forms/formSeatNames';
import { loadSeats } from '../seats/seat';
import type { LearnerProgress } from './learn';

export async function learnerNames(
  area: string, holders: readonly Pick<LearnerProgress, 'holder' | 'roleId' | 'seatId'>[], me: Pick<Me, 'ring' | 'roles' | 'names'>,
  alsoIn: readonly (string | null | undefined)[] = []
): Promise<Map<string, string>> {
  const seats = new Map<string, string>();
  const roles = new Map<string, string>();
  const wantedSeats = new Set(holders.flatMap((h) => (h.seatId === null ? [] : [h.seatId.toLowerCase()])));
  const wantedRoles = new Set(holders.flatMap((h) => (h.roleId === null ? [] : [h.roleId.toLowerCase()])));
  const seatsLeft = () => new Set([...wantedSeats].filter((id) => !seats.has(id)));
  const rolesLeft = () => [...wantedRoles].some((id) => !roles.has(id));

  for (const r of me.roles) if (me.names.has(r.id)) roles.set(r.id.toLowerCase(), me.names.get(r.id)!);

  /* Das Formular, dem der Bereich gehört, zuerst: dort stehen alle Menschen eines virtuellen Bereichs. */
  for (const [id, name] of await virtualSeatNames(area, wantedSeats, me.ring).catch(() => null) ?? []) seats.set(id, name);

  if (seatsLeft().size > 0 || rolesLeft()) {
    const mine = await loadAreas().then((r) => r.areas, () => [] as readonly AreaRow[]);
    const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
    const where: string[] = [];
    for (let at: string | null = area; at !== null && where.length < 16 && !where.some((w) => same(w, at!));) {
      where.push(at);
      at = mine.find((a) => same(a.areaId, where[where.length - 1]!))?.parentAreaId ?? null;
    }
    for (const extra of alsoIn) if (extra != null && extra !== '' && !where.some((w) => same(w, extra))) where.push(extra);

    for (const one of where) {
      const left = seatsLeft();
      if (left.size > 0) {
        for (const seat of (await loadSeats(one, left).catch(() => ({ seats: [] }))).seats) {
          const name = seat.recipientName?.trim() ?? '';
          if (name !== '') seats.set(seat.seatId.toLowerCase(), name);
        }
      }
      if (rolesLeft()) {
        try {
          for (const [role, name] of await openNames(await areaKeys(me.ring, one), one, (await loadAreaNames(one)).names)) {
            if (!roles.has(role.toLowerCase())) roles.set(role.toLowerCase(), name);
          }
        } catch { /* ohne Namen */ }
      }
      if (seatsLeft().size === 0 && !rolesLeft()) break;
    }
  }

  const out = new Map<string, string>();
  for (const h of holders) {
    const name = h.seatId !== null ? seats.get(h.seatId.toLowerCase()) : h.roleId !== null ? roles.get(h.roleId.toLowerCase()) : undefined;
    if (name !== undefined) out.set(h.holder, name);
  }
  return out;
}
