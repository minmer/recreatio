/**
 * P5 — DAS DOKUMENT EINER GRUPPE AUS EINEM BAUPLAN lesen (`StoredGroup`, `groups/groupPlan.ts`): es liegt, wo das
 * Dokument einer Einheit liegt (`area_setup`, versiegelt unter dem Epochenschlüssel), und öffnet sich für jeden, der
 * die Gruppe liest — auch über einen Link. Klein gehalten: Cogita liest daraus die Rolle, die lernt.
 */

import { loadSetup } from '../communities/communityStore';
import type { Ring } from '../core/keys';
import { isStoredGroup, type StoredGroup } from './groupPlan';

/** `null`: die Gruppe ist nicht aus einem Bauplan (oder ihr Dokument geht nicht auf). */
export async function loadGroupSetup(ring: Ring | null, areaId: string): Promise<{ stored: StoredGroup; version: number } | null> {
  const row = await loadSetup(ring, areaId);
  return row.stored !== null && isStoredGroup(row.stored) ? { stored: row.stored, version: row.version } : null;
}
