/**
 * 2026-12-29 — WHAT STANDS BESIDE THE TIME OF A MASS. The notice of the service gives a time and the name written for the notice; the place, and
 * a name written like in any other entry, lie in the entry itself, readable for whoever may read the calendar. "Holy Mass" under every time says
 * nothing and is left out; so is the place where nearly all of them are.
 */

export interface MassSpot { readonly name: string; readonly place: string }

/* Not a text: the ways a Mass is called when it has no name of its own, in the three languages. */
const ORDINARY = /^(msza(?:\s+(?:święta|św\.))?|(?:heilige\s+|hl\.\s*)?messe|(?:holy\s+)?mass)(?=$|[\s,–—-])\s*[,–—-]?\s*/iu; // i18n-ignore

/** The name without the word everybody expects: "Msza święta z udziałem dzieci" → "z udziałem dzieci", "Msza święta" → "". */
export function ownName(name: string, calendarTitle = ''): string {
  const said = name.trim();
  if (said === '' || said === calendarTitle.trim()) return '';
  const rest = said.replace(ORDINARY, '');
  /* "Msza wieczorna", "Messe am Abend": one more word is a name as a whole. */
  return rest === '' ? '' : rest.includes(' ') && /^\p{Ll}/u.test(rest) ? rest : said;
}

/** The place most of them share: said nowhere, because it goes without saying. `null`: there is none. */
export function usualPlace(spots: readonly MassSpot[]): string | null {
  const count = new Map<string, number>();
  for (const s of spots) if (s.place !== '') count.set(s.place, (count.get(s.place) ?? 0) + 1);
  const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
  return top === undefined || top[1] * 2 <= spots.length ? null : top[0];
}
