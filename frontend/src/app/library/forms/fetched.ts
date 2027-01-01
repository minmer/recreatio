/**
 * FORMS — WHICH PIECE OF A WEBSITE'S HOUR BELONGS TO A PLACE THAT IS MISSING HERE. The website gives a whole hour in its own parts (`fetch/office.ts`),
 * and only when it prays the same psalms. A piece goes to a place only where nobody has to guess; else there is the link.
 *
 * Pure. Check: `scripts/app-forms-fetched-check.mjs`.
 */
import type { LitEntity } from '../liturgy/schema';

export interface Asked { readonly name: string; readonly resourceId?: string; readonly required: boolean; readonly status: string }
export interface Piece { readonly name: string; readonly psalm?: string; readonly lines: readonly string[] }

const PSALMODY = /^psalmody\.\d+/;
/** Where psalms are compared. A canticle elsewhere (of the gospel) is called in too many ways. */
const COMPARED = /^(?:psalmody\.\d+|invitatory$)/;

/**
 * The psalms an hour prays, in order, in the usual (Hebrew) counting; also of a psalm whose words are missing, as long as the book names it. `null`: one
 * of them is not known, so nobody can say whether another hour is the same. Canticles have no number and are not compared.
 */
export function psalmsOf(places: readonly Asked[], index: ReadonlyMap<string, LitEntity>): readonly number[] | null {
  const out: number[] = [];
  for (const p of places) {
    if (!COMPARED.test(p.name) || p.status === 'omitted' || (!p.required && p.status === 'missing')) continue;
    const e = p.resourceId === undefined ? undefined : index.get(p.resourceId);
    const text = e?.entity_type === 'text_resource' ? e : undefined, workId = text?.work_id ?? (e?.entity_type === 'passage_definition' ? e.work_id : undefined);
    const w = workId === undefined ? undefined : index.get(workId), work = w?.entity_type === 'canonical_work' ? w : undefined;
    if (text?.resource_type === 'canticle') continue;
    if (text?.resource_type !== 'psalm' && work?.work_type !== 'psalm') {
      /* a place for a psalm where nobody knows what is prayed */
      if (work === undefined) return null;
      continue;
    }
    const n = Number(work?.numbering_systems?.hebrew);
    if (!Number.isInteger(n) || n < 1 || n > 150) return null;
    out.push(n);
  }
  return out;
}

/** The pieces for one place; none where the website does not mark it, or marks something that could be another place too. `places`: all places of the hour that are shown. */
export function piecesFor(place: string, places: readonly string[], parts: readonly Piece[]): readonly Piece[] {
  const named = (name: string): readonly Piece[] => parts.filter((p) => p.name === name);
  if (PSALMODY.test(place)) {
    const own = places.filter((p) => PSALMODY.test(p)), there = named('psalmody').filter((p) => p.psalm !== undefined);
    return own.length === there.length && own.includes(place) ? [there[own.indexOf(place)]!] : [];
  }
  if (named(place).length > 0) return named(place);
  const base = place.replace(/\.\d+$/, '');
  /* "reading" on the website is only then "reading.1" here when there is no second one */
  if (base !== place) return places.filter((p) => p === base || p.startsWith(`${base}.`)).length === 1 ? named(base) : [];
  return place === 'gospel_canticle' ? named('canticle') : [];
}
