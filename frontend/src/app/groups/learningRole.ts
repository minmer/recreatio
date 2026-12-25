/**
 * GELENK 10 — DIE ROLLE, DIE LERNT (People & Groups, Paket 5): `learningRoleOf(areaId)`.
 *
 * Eine Gruppe aus einem Bauplan sagt selbst, welche ihrer Positionen lernt (`"learns": true`, `groups/groupPlan.ts`);
 * Cogita fragt die Gruppe, statt nach einem Schlüssel einer Rolle zu suchen. `null`: die Gruppe sagt es nicht — eine,
 * die vor den Bauplänen entstand (dann gilt, was Cogita bisher tat), oder eine, in der niemand lernt, oder eine, deren
 * Dokument dieser Browser nicht öffnet. Wer die Gruppe über einen Link liest, bekommt die Antwort auch.
 */

import type { Ring } from '../core/keys';
import { keysFor } from '../core/ringOf';
import { whoNow } from '../core/session';
import { loadGroupSetup } from './groupStore';
import { learningRoleIn } from './groupPlan';

export async function learningRoleOf(areaId: string, ring?: Ring | null): Promise<string | null> {
  let use: Ring | null = ring ?? null;
  if (ring === undefined) {
    const who = whoNow();
    use = who === null ? null : await keysFor(who).then((k) => k.ring, () => null);
  }
  const found = await loadGroupSetup(use, areaId).catch(() => null);
  return learningRoleIn(found?.stored ?? null);
}
