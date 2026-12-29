/**
 * 0154 — DIE ZWEITEN HÜLLEN HINAUS (`POST /workspace/grants/held`, `Roles/HeldGrants.cs`).
 *
 * Ein Lauf durch die Zuteilungen (`keys.ts`, `Ring.walk`; die Epochen in `areas/area.ts`) versiegelt, was er über RSA
 * geöffnet hat, noch einmal unter dem Schlüssel der haltenden Rolle und prüft es. Hier geht es hinaus: still, in
 * Teilen zu 200, jedes nur einmal je Tab. Nur für ein Konto mit eigenen Schlüsseln; sagt der Dienst nein (der Schalter,
 * ein Dienst von vorher), versucht es dieser Tab nicht weiter. Ohne Netz: beim nächsten Lauf.
 */

import { forgetOnLeaving } from './leaving';
import type { HeldWrite } from './keys';
import { call, Unreachable, type Who } from './session';

const PART = 200;

const sent = new Set<string>();
let refused = false;

const slot = (w: HeldWrite): string => `${w.holderRoleId}|${w.keyKind}|${w.keyRef}|${w.epoch ?? ''}`;

export async function writeHeld(who: Who | null, items: readonly HeldWrite[]): Promise<void> {
  if (refused || who === null || who.ownKeys !== true || items.length === 0) return;
  const fresh = items.filter((w) => !sent.has(slot(w)));
  for (let i = 0; i < fresh.length; i += PART) {
    const part = fresh.slice(i, i + PART);
    for (const w of part) sent.add(slot(w));
    try {
      await call('/workspace/grants/held', { method: 'POST', body: JSON.stringify({ items: part }) });
    } catch (e) {
      for (const w of part) sent.delete(slot(w));
      if (!(e instanceof Unreachable)) refused = true;
      return;
    }
  }
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  sent.clear(); refused = false;
});
