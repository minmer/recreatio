/**
 * WIE DIE MENSCHEN EINES FORMULARS HEISSEN — für Stellen ausserhalb des Formulars, die nur ihre Plätze kennen (2026-12-20).
 *
 * Wer in einem „Bereich der Person" (0120) lernt, schreibt oder etwas erledigt, ist dort ein Platz ohne Namen: der Name steht
 * beim Formular. Und dort an zwei Stellen:
 *
 * <code>
 *   am Platz            in DEM Bereich, in den die Namensfrage schreibt (`FormCard` `home`) — das ist oft nicht der Bereich
 *                       des Formulars: ein Formular kann seine Antworten in mehrere Bereiche schreiben
 *   in den Antworten    Imię i nazwisko, wie sie in der Liste der Anmeldungen stehen (`fullNameOf`) — auch wenn am Platz
 *                       (noch) keiner steht
 * </code>
 *
 * Geöffnet wird nur, was gebraucht wird: die Plätze, nach denen gefragt ist, und von ihren Antworten nur die Namen.
 */

import type { Ring } from '../core/keys';
import { loadSeats } from '../seats/seat';
import { asked, fullNameOf, loadFields, type SealedField } from './form';
import { intakeKeyOf, spareIntakeKeys } from './rewrap';
import { loadRegistrations, readAcross, type IntakeKey } from './submissions';
import { loadVirtualAreas, loadVirtualPlan } from './virtualAreas';

/** Ein Name aus den Antworten: wie in der Liste der Anmeldungen — der volle Name, sonst die erste ausgefüllte Zeile. */
const nameFields = (fields: readonly SealedField[]): readonly SealedField[] => {
  const named = fields.filter((f) => f.identityRole === 'given_name' || f.identityRole === 'surname' || f.identityRole === 'nickname');
  return named.length > 0 ? named : fields.filter((f) => f.kind === 'line');
};

const nameFrom = (fields: readonly SealedField[], values: ReadonlyMap<string, string>): string | null =>
  fullNameOf(fields, (id) => values.get(id))
    ?? fields.map((f) => (f.kind === 'line' ? values.get(f.fieldId)?.trim() ?? '' : '')).find((v) => v !== '') ?? null;

/**
 * Die Namen der Plätze `wanted` (Kennungen, klein geschrieben) aus diesem Formular. Was dieser Bund nicht öffnet, fehlt —
 * nichts wirft.
 */
export async function formSeatNames(partId: string, formAreaId: string | null, wanted: ReadonlySet<string>, ring: Ring): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  if (wanted.size === 0) return names;
  const missing = () => new Set([...wanted].filter((id) => !names.has(id)));

  const all = await loadFields(partId).then((r) => r.fields, () => [] as readonly SealedField[]);
  const areas = [...new Set([...all.map((f) => f.areaId), ...(formAreaId === null ? [] : [formAreaId])])];

  /* 1. Am Platz — in jedem Bereich, in den das Formular schreibt. */
  for (const { seats } of await Promise.all(areas.map((area) => loadSeats(area, wanted).catch(() => ({ seats: [] }))))) {
    for (const seat of seats) {
      const name = seat.recipientName?.trim() ?? '';
      if (name !== '') names.set(seat.seatId.toLowerCase(), name);
    }
  }
  if (missing().size === 0) return names;

  /* 2. Aus den Antworten — nur dieser Menschen, nur die Fragen nach dem Namen (zuerst die, die das Formular noch stellt). */
  const left = missing();
  const registrations = await loadRegistrations(partId, true).then((r) => r.registrations, () => []);
  const theirs = registrations.filter((r) => r.seatId !== null && r.baseId === null && left.has(r.seatId.toLowerCase()));
  if (theirs.length === 0) return names;

  const asking = nameFields(asked(all));
  const ask = asking.length > 0 ? asking : nameFields(all);
  const areaOf = new Map(all.map((f) => [f.fieldId, f.areaId]));
  const keys = (await Promise.all(areas.map((area) => intakeKeyOf(area, ring)))).filter((k): k is IntakeKey => k !== null);
  let spare: Promise<IntakeKey[]> | null = null;
  for (const one of theirs) {
    const own = { ...one, values: one.values.filter((v) => ask.some((f) => f.fieldId === v.fieldId)) };
    /* Eine frühe Berichtigung über den Link kann unter einer anderen Annahme liegen: zuerst die des Formulars, dann wie die Kanzlei alle. */
    let { values } = await readAcross(own, keys, areaOf, keys);
    if (values.size < own.values.length) {
      spare ??= spareIntakeKeys(ring, areas).catch(() => []);
      values = new Map([...(await readAcross(own, [], areaOf, await spare)).values, ...values]);
    }
    const name = nameFrom(ask, values);
    if (name !== null) names.set(one.seatId!.toLowerCase(), name);
  }
  return names;
}

/**
 * Dasselbe von einem virtuellen Bereich aus („Bereiche der Personen"): er sagt, zu welchem Formular er gehört. `null`: kein
 * virtueller Bereich — oder einer, dessen Formular ich nicht führe.
 */
export async function virtualSeatNames(areaId: string, wanted: ReadonlySet<string>, ring: Ring): Promise<Map<string, string> | null> {
  if (wanted.size === 0) return new Map();
  const form = await loadVirtualPlan(areaId)
    .then(async (plan) => ({ id: plan.moduleId, areaId: (await loadVirtualAreas(plan.moduleId).catch(() => null))?.formAreaId ?? null }), () => null);
  return form === null ? null : formSeatNames(form.id, form.areaId, wanted, ring);
}
