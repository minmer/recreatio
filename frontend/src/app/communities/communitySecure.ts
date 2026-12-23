/**
 * 2026-12-23 — PHASE 0, P0.4: „DIE WURZEL SICHERN" — die allgemeine Regel für jeden Schritt, der vorhandene Daten
 * anfasst (PEOPLE-AND-GROUPS.md §12.2), für die Wurzel einer Wspólnota. Für jede Wspólnota derselbe Schritt:
 *
 *   1. Neben, nie über: die Wurzel in der alten Form wird EINMAL in der neuen gespeichert, mit demselben {doc, state};
 *      die Fassung davor geht als „kept" in den Verlauf (das Kürzen auf zwanzig überspringt sie).
 *   2. Verglichen: ein zweiter Lauf holt beide beim Dienst, öffnet die alte und die neue und vergleicht doc und state.
 *      Das Ergebnis geht nach `app.move_check` (kind "community-root", refId = der Bereich der Wurzel).
 *   3. Ungleich: gezeigt, und hier ist Schluss. Gelöscht wird nichts — den Vermerk „kept" nimmt erst ein eigener,
 *      vom Eigentümer bestätigter Schritt weg (nicht dieser Browser).
 */

import type { Ring, SealedRole } from '../core/keys';
import type { StoredCommunity } from './communityJson';
import { compareBodies } from './communityRoot';
import { loadHistory, loadRootCheck, loadSetup, readersFor, recordRootCheck, saveRoot } from './communityStore';

/** Wo eine Wurzel steht. */
export type RootStand =
  /** Alte Form; `keeps: false` — der Dienst kann die vorige Fassung noch nicht behalten (0148 fehlt): warten. */
  | { readonly kind: 'old'; readonly keeps: boolean }
  /** Neue Form, die alte ist behalten, aber noch nicht (oder nicht mehr feststellbar) verglichen. */
  | { readonly kind: 'unchecked' }
  | { readonly kind: 'equal' }
  | { readonly kind: 'unequal'; readonly note: string | null }
  /** Neue Form ohne alte (gleich so angelegt) — nichts zu vergleichen. */
  | { readonly kind: 'fresh' }
  /** Keine Wurzel, nicht zu öffnen, oder ein Dienst ohne Vergleich. */
  | { readonly kind: 'none' };

/** Was der Vergleich ergab. `cannot`: eine der beiden Fassungen ist nicht (mehr) da oder öffnet sich nicht. */
export type Compared =
  | { readonly outcome: 'equal' }
  | { readonly outcome: 'unequal'; readonly note: string | null }
  | { readonly outcome: 'nothing' }
  | { readonly outcome: 'cannot'; readonly why: 'gone' | 'closed' }
  | { readonly outcome: 'serviceOld' };

const isCommunity = (s: unknown): s is StoredCommunity => (s as { kind?: string } | null)?.kind === 'community';

/** Der Stand einer Wurzel — ohne etwas zu ändern. */
export async function rootStand(ring: Ring, areaId: string): Promise<RootStand> {
  const row = await loadSetup(ring, areaId);
  if (row.form === 'old' && isCommunity(row.stored)) return { kind: 'old', keeps: row.keeps };
  if (row.form !== 'sealed') return { kind: 'none' };
  const kept = await loadHistory(ring, areaId, (h) => h.kept).then((h) => h.length, () => -1);
  if (kept === 0) return { kind: 'fresh' };
  if (kept < 0) return { kind: 'none' };
  const check = await loadRootCheck(areaId).catch(() => null);
  if (check === null) return { kind: 'none' };
  const id = areaId.toLowerCase();
  if (check.equal.some((x) => x.toLowerCase() === id)) return { kind: 'equal' };
  const bad = check.unequal.find((x) => x.refId.toLowerCase() === id);
  return bad !== undefined ? { kind: 'unequal', note: bad.note } : { kind: 'unchecked' };
}

/**
 * DER ZWEITE LAUF: die jüngste behaltene alte Fassung und die Fassung gleich danach (die Umwandlung) beim Dienst holen,
 * beide öffnen, doc und state vergleichen. Schreibt nichts.
 */
export async function compareRoot(ring: Ring, areaId: string): Promise<Compared> {
  const kept = (await loadHistory(ring, areaId, (h) => h.kept)).filter((h) => h.form === 'old' && isCommunity(h.stored));
  if (kept.length === 0) return { outcome: 'nothing' };
  const old = kept.reduce((a, b) => (b.version > a.version ? b : a));
  const target = old.version + 1;
  const row = await loadSetup(ring, areaId);
  let now: unknown = null;
  let form = row.form;
  if (row.version === target) now = row.stored;
  else {
    const later = await loadHistory(ring, areaId, (h) => h.version === target && !h.kept);
    if (later.length === 0) return { outcome: 'cannot', why: 'gone' };
    now = later[0].stored;
    form = later[0].form;
  }
  if (form !== 'sealed') return { outcome: 'cannot', why: 'gone' };
  if (!isCommunity(now)) return { outcome: 'cannot', why: 'closed' };
  const result = compareBodies(old.stored as StoredCommunity, now);
  return result.equal ? { outcome: 'equal' } : { outcome: 'unequal', note: result.note };
}

/**
 * „ZABEZPIECZ KORZEŃ": umwandeln (falls noch die alte Form), dann vergleichen und das Ergebnis festhalten.
 * Gegen einen Dienst ohne 0148 geschieht nichts (`serviceOld`).
 */
export async function secureRoot(ring: Ring, saver: SealedRole, areaId: string): Promise<Compared> {
  const row = await loadSetup(ring, areaId);
  if (row.form === 'old' && isCommunity(row.stored)) {
    if (!row.keeps) return { outcome: 'serviceOld' };
    const stored = row.stored;
    const readers = await readersFor(ring, saver, areaId, stored.doc, stored.state);
    await saveRoot(ring, areaId, stored, row.version, { sealed: true, keepPrevious: true, readers });
  }
  const compared = await compareRoot(ring, areaId);
  if (compared.outcome === 'equal') await recordRootCheck(areaId, true, null);
  else if (compared.outcome === 'unequal') await recordRootCheck(areaId, false, compared.note);
  return compared;
}
