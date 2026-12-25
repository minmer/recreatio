/**
 * 2026-12-25 — „WHERE I SPOKE ABOUT THIS" (Common goal, Cogita package 2): the texts of the Scriptorium that point at an entry of a
 * knowledge base or a tower of its world, as rows. Pure; `textsHereLoad.ts` (loaded only when the list is asked for) feeds it from
 * joint 2 (`library/pointsAt.ts` `textsAbout`, newest first) and the reference index (where in the text the pointer stands).
 * <code>
 *   day        the newest delivery's day, else the text's own (`TextAbout.date`)
 *   spokenAt   where it was spoken: the newest delivery's place (else its occasion), else the text's
 *   where      the place in the text: „plan, point 2.1 · J 6,35"; empty when the text as a whole is about it (`about`)
 *   href       the one page of the text (`sermonPath`), at that point of the plan and that delivery when there are such
 * </code>
 */

import { sermonPath } from '../../scriptorium/sermons/modes';

/** An entry as the rows need it (a `LibEntry` is one). */
export interface TextLike {
  readonly id: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/** What `textsAbout` gives for one text (`TextAbout` is one). */
export interface TextAboutLike {
  readonly text: TextLike;
  readonly store: { readonly libraryId: string; readonly name: string };
  /** Newest first. */
  readonly deliveries: readonly TextLike[];
  /** `YYYY-MM-DD`, or empty. */
  readonly date: string;
  /** The place in the target (a locator), or empty. */
  readonly place: string;
}

/** One pointer of the reference index: who points, in which field, at which point of a plan, said in words. */
export interface PlaceInText {
  readonly from: string;
  readonly field: string;
  readonly at?: string;
  readonly where: string;
}

export interface TextHere {
  readonly key: string;
  readonly libraryId: string;
  readonly textId: string;
  /** Empty: the text has no title. */
  readonly title: string;
  /** `YYYY-MM-DD`, or empty. */
  readonly day: string;
  readonly spokenAt: string;
  readonly deliveries: number;
  readonly where: string;
  /** The point of the plan the address opens at, or `null`. */
  readonly point: string | null;
  /** The delivery the address opens with, or `null`. */
  readonly delivery: string | null;
  readonly href: string;
  /** The name of the Scriptorium it lies in. */
  readonly store: string;
}

const line = (data: Readonly<Record<string, unknown>>, key: string): string => {
  const v = data[key];
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
};

/** The most telling place of several: a point of the plan, else any place said in words, else none (`about`: the whole text). */
export function bestPlace(places: readonly PlaceInText[]): PlaceInText | null {
  return places.find((p) => p.field === 'plan' && p.at !== undefined && p.at !== '')
    ?? places.find((p) => p.where !== '')
    ?? null;
}

/** Where a text was spoken: the newest delivery's place (else its occasion), else the text's own. */
export function spokenAtOf(text: TextLike, deliveries: readonly TextLike[]): string {
  const newest = deliveries[0];
  if (newest !== undefined) {
    const said = line(newest.data, 'place') || line(newest.data, 'occasion');
    if (said !== '') return said;
  }
  return line(text.data, 'place') || line(text.data, 'occasion');
}

/**
 * The rows, in the order given (newest first). `placesOf(ids)`: the pointers that stand in these entries (the text and its
 * deliveries) — the best one says where in the text, and the address opens there.
 */
export function textsHere(texts: readonly TextAboutLike[], placesOf: (ids: readonly string[]) => readonly PlaceInText[]): TextHere[] {
  const seen = new Set<string>();
  const out: TextHere[] = [];
  for (const x of texts) {
    const key = `${x.store.libraryId}:${x.text.id}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const own = placesOf([x.text.id]);
    const fromDeliveries = placesOf(x.deliveries.map((d) => d.id));
    const best = bestPlace(own) ?? bestPlace(fromDeliveries);
    const point = best !== null && best.field === 'plan' && best.at !== undefined && best.at !== '' && own.includes(best) ? best.at : null;
    /* A pointer in a delivery opens that delivery; otherwise the newest one (the day shown is its day). */
    const delivery = best !== null && !own.includes(best) ? best.from : x.deliveries[0]?.id ?? null;
    /* the index's words already carry the locator („plan, point 2 · J 6,35"); without them the locator alone */
    const where = best !== null && best.where !== '' ? best.where : x.place;
    out.push({
      key, libraryId: x.store.libraryId, textId: x.text.id, title: line(x.text.data, 'title'), day: /^\d{4}-\d{2}-\d{2}$/.test(x.date) ? x.date : '',
      spokenAt: spokenAtOf(x.text, x.deliveries), deliveries: x.deliveries.length, where, point, delivery,
      href: sermonPath(x.store.libraryId, x.text.id, null, point, delivery), store: x.store.name
    });
  }
  return out;
}

/** A day `YYYY-MM-DD` as a date at noon (so no time zone moves it to the day before), or `null`. */
export const dayDate = (day: string): Date | null => (/^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T12:00:00`) : null);
